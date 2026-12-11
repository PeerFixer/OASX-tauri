use crate::runtime::ServerRuntime;
use serde::Serialize;
use std::io::{BufRead, BufReader};
use std::process::{Child, Command, Stdio};
use std::sync::{Arc, Mutex};
use std::thread;
use tauri::{AppHandle, Emitter};

#[cfg(target_os = "windows")]
use std::os::windows::process::CommandExt;

pub const EVENT_SERVER_LOG: &str = "oas-server-log";
pub const EVENT_SERVER_STATE: &str = "oas-server-state";

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ServerLogPayload {
    pub line: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ServerStatusPayload {
    pub running: bool,
    pub phase: String,
}

struct ProcessInner {
    generation: u64,
    running: bool,
    phase: String,
    child: Option<Child>,
}

#[derive(Clone)]
pub struct ServerProcessManager {
    inner: Arc<Mutex<ProcessInner>>,
}

impl Default for ServerProcessManager {
    fn default() -> Self {
        Self::new()
    }
}

impl ServerProcessManager {
    pub fn new() -> Self {
        Self {
            inner: Arc::new(Mutex::new(ProcessInner {
                generation: 0,
                running: false,
                phase: "idle".to_string(),
                child: None,
            })),
        }
    }

    pub fn status(&self) -> ServerStatusPayload {
        let guard = self.inner.lock().unwrap();
        ServerStatusPayload {
            running: guard.running,
            phase: guard.phase.clone(),
        }
    }

    pub fn stop(&self, app: Option<&AppHandle>) {
        let child_to_kill = {
            let mut guard = self.inner.lock().unwrap();
            guard.generation = guard.generation.wrapping_add(1);
            guard.running = false;
            guard.phase = "idle".to_string();
            guard.child.take()
        };

        if let Some(mut child) = child_to_kill {
            kill_child_tree(&mut child);
        }

        if let Some(handle) = app {
            emit_state(handle, false, "idle");
        }
    }

    pub fn start(&self, app: AppHandle, root: String) -> Result<(), String> {
        let initial_runtime = ServerRuntime::load(&root)?;

        // Terminate any previous process managed by OASX before launching.
        self.stop(None);

        let run_gen = {
            let mut guard = self.inner.lock().unwrap();
            guard.generation = guard.generation.wrapping_add(1);
            guard.running = true;
            guard.phase = "installer".to_string();
            guard.generation
        };

        emit_state(&app, true, "installer");
        emit_log(
            &app,
            format!(
                "INFO: OAS working directory: {}",
                initial_runtime.root.to_string_lossy()
            ),
        );

        let manager = self.clone();
        thread::spawn(move || {
            // Step 1: python -m deploy.installer
            let installer_ok = manager.run_step(
                &app,
                run_gen,
                &initial_runtime,
                &["-m", "deploy.installer"],
            );
            if !installer_ok || !manager.is_current_generation(run_gen) {
                manager.finish_if_current(&app, run_gen);
                return;
            }

            // Re-validate deploy.yaml because deploy.installer may update paths.
            let runtime_after_install = match ServerRuntime::load(&root) {
                Ok(rt) => rt,
                Err(err) => {
                    emit_log(&app, format!("ERROR: {err}"));
                    manager.finish_if_current(&app, run_gen);
                    return;
                }
            };

            {
                let mut guard = manager.inner.lock().unwrap();
                if guard.generation != run_gen {
                    return;
                }
                guard.phase = "server".to_string();
            }
            emit_state(&app, true, "server");
            emit_log(&app, "INFO: Start OAS".to_string());

            // Step 2: python server.py
            let _ = manager.run_step(&app, run_gen, &runtime_after_install, &["server.py"]);
            manager.finish_if_current(&app, run_gen);
        });

        Ok(())
    }

    fn is_current_generation(&self, run_gen: u64) -> bool {
        let guard = self.inner.lock().unwrap();
        guard.generation == run_gen && guard.running
    }

    fn finish_if_current(&self, app: &AppHandle, run_gen: u64) {
        let mut should_emit = false;
        {
            let mut guard = self.inner.lock().unwrap();
            if guard.generation == run_gen {
                guard.running = false;
                guard.phase = "idle".to_string();
                guard.child = None;
                should_emit = true;
            }
        }
        if should_emit {
            emit_state(app, false, "idle");
        }
    }

    fn run_step(
        &self,
        app: &AppHandle,
        run_gen: u64,
        runtime: &ServerRuntime,
        args: &[&str],
    ) -> bool {
        let (path_key, path_val) = runtime.environment();
        let mut cmd = Command::new(&runtime.python);
        cmd.args(args)
            .current_dir(&runtime.root)
            .env(path_key, path_val)
            .env("PYTHONUNBUFFERED", "1")
            .stdout(Stdio::piped())
            .stderr(Stdio::piped());

        #[cfg(target_os = "windows")]
        {
            const CREATE_NO_WINDOW: u32 = 0x0800_0000;
            cmd.creation_flags(CREATE_NO_WINDOW);
        }

        let mut child = match cmd.spawn() {
            Ok(c) => c,
            Err(err) => {
                emit_log(app, format!("ERROR: Failed to spawn process: {err}"));
                return false;
            }
        };

        let stdout = child.stdout.take();
        let stderr = child.stderr.take();

        {
            let mut guard = self.inner.lock().unwrap();
            if guard.generation != run_gen {
                kill_child_tree(&mut child);
                return false;
            }
            guard.child = Some(child);
        }

        let out_handle = stdout.map(|stream| {
            let app_clone = app.clone();
            thread::spawn(move || {
                let reader = BufReader::new(stream);
                for line in reader.lines().map_while(Result::ok) {
                    emit_log(&app_clone, format!("INFO: {line}"));
                }
            })
        });

        let err_handle = stderr.map(|stream| {
            let app_clone = app.clone();
            thread::spawn(move || {
                let reader = BufReader::new(stream);
                for line in reader.lines().map_while(Result::ok) {
                    emit_log(&app_clone, format!("INFO: {line}"));
                }
            })
        });

        // Poll child completion while holding lock only briefly so stop() can interrupt immediately.
        let mut exit_ok = false;
        loop {
            {
                let mut guard = self.inner.lock().unwrap();
                if guard.generation != run_gen {
                    break;
                }
                match guard.child.as_mut() {
                    Some(child_ref) => match child_ref.try_wait() {
                        Ok(Some(status)) => {
                            guard.child = None;
                            exit_ok = status.success();
                            if !exit_ok {
                                emit_log(
                                    app,
                                    format!("ERROR: Process exited with status: {status}"),
                                );
                            }
                            break;
                        }
                        Ok(None) => {}
                        Err(err) => {
                            guard.child = None;
                            emit_log(app, format!("ERROR: Failed waiting for process: {err}"));
                            break;
                        }
                    },
                    None => break,
                }
            }
            thread::sleep(std::time::Duration::from_millis(80));
        }

        if let Some(h) = out_handle {
            let _ = h.join();
        }
        if let Some(h) = err_handle {
            let _ = h.join();
        }

        exit_ok
    }
}

fn kill_child_tree(child: &mut Child) {
    #[cfg(target_os = "windows")]
    {
        let pid = child.id();
        let _ = Command::new("taskkill")
            .args(["/F", "/T", "/PID", &pid.to_string()])
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .status();
    }
    let _ = child.kill();
    let _ = child.wait();
}

fn emit_log(app: &AppHandle, line: String) {
    let _ = app.emit(EVENT_SERVER_LOG, ServerLogPayload { line });
}

fn emit_state(app: &AppHandle, running: bool, phase: &str) {
    let _ = app.emit(
        EVENT_SERVER_STATE,
        ServerStatusPayload {
            running,
            phase: phase.to_string(),
        },
    );
}
