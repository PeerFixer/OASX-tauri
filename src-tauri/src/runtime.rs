use serde::Serialize;
use serde_yaml::Value;
use std::env;
use std::fs;
use std::path::{Component, Path, PathBuf};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RuntimeValidationResult {
    pub valid: bool,
    pub root: String,
    pub python: Option<String>,
    pub git: Option<String>,
    pub adb: Option<String>,
    pub error: Option<String>,
}

#[derive(Debug, Clone)]
pub struct ServerRuntime {
    pub root: PathBuf,
    pub python: PathBuf,
    pub git: PathBuf,
    pub adb: Option<PathBuf>,
}

impl ServerRuntime {
    pub fn load(root: &str) -> Result<Self, String> {
        let trimmed = root.trim();
        if trimmed.is_empty() {
            return Err("OAS root path is empty".to_string());
        }

        let raw_dir = PathBuf::from(trimmed);
        let directory = if raw_dir.is_absolute() {
            normalize_path(&raw_dir)
        } else {
            let cwd = env::current_dir().map_err(|e| format!("Cannot read current dir: {e}"))?;
            normalize_path(&cwd.join(raw_dir))
        };

        for rel in ["config/deploy.yaml", "deploy/installer.py"] {
            let target = directory.join(rel);
            if !target.is_file() {
                return Err(format!("Missing OAS file: {rel}"));
            }
        }

        let deploy_yaml_path = directory.join("config").join("deploy.yaml");
        let content = fs::read_to_string(&deploy_yaml_path)
            .map_err(|e| format!("Failed to read config/deploy.yaml: {e}"))?;
        let document: Value = serde_yaml::from_str(&content)
            .map_err(|e| format!("Invalid YAML in config/deploy.yaml: {e}"))?;

        let deploy = document
            .get("Deploy")
            .and_then(Value::as_mapping)
            .ok_or_else(|| "Missing Deploy section in config/deploy.yaml".to_string())?;

        let python = resolve_executable(&directory, deploy, "Python", "PythonExecutable", true)?
            .ok_or_else(|| "Missing or invalid Deploy.Python.PythonExecutable".to_string())?;
        let git = resolve_executable(&directory, deploy, "Git", "GitExecutable", true)?
            .ok_or_else(|| "Missing or invalid Deploy.Git.GitExecutable".to_string())?;
        let adb = resolve_executable(&directory, deploy, "Adb", "AdbExecutable", false)?;

        Ok(Self {
            root: directory,
            python,
            git,
            adb,
        })
    }

    pub fn to_validation_result(&self) -> RuntimeValidationResult {
        RuntimeValidationResult {
            valid: true,
            root: self.root.to_string_lossy().to_string(),
            python: Some(self.python.to_string_lossy().to_string()),
            git: Some(self.git.to_string_lossy().to_string()),
            adb: self.adb.as_ref().map(|p| p.to_string_lossy().to_string()),
            error: None,
        }
    }

    pub fn path_env_key() -> String {
        env::vars()
            .find(|(k, _)| k.eq_ignore_ascii_case("PATH"))
            .map(|(k, _)| k)
            .unwrap_or_else(|| "PATH".to_string())
    }

    pub fn build_path_env(&self, existing_path: Option<&str>, separator: char) -> String {
        let mut entries: Vec<String> = Vec::new();
        if let Some(py_dir) = self.python.parent() {
            entries.push(py_dir.to_string_lossy().to_string());
            entries.push(py_dir.join("Scripts").to_string_lossy().to_string());
        }
        if let Some(git_dir) = self.git.parent() {
            entries.push(git_dir.to_string_lossy().to_string());
        }
        if let Some(adb_dir) = self.adb.as_ref().and_then(|p| p.parent()) {
            entries.push(adb_dir.to_string_lossy().to_string());
        }
        if let Some(existing) = existing_path {
            if !existing.is_empty() {
                entries.push(existing.to_string());
            }
        }
        entries.join(&separator.to_string())
    }

    pub fn environment(&self) -> (String, String) {
        let key = Self::path_env_key();
        let existing = env::var(&key).ok();
        let sep = if cfg!(windows) { ';' } else { ':' };
        let value = self.build_path_env(existing.as_deref(), sep);
        (key, value)
    }
}

fn resolve_executable(
    root: &Path,
    deploy: &serde_yaml::Mapping,
    section: &str,
    key: &str,
    required: bool,
) -> Result<Option<PathBuf>, String> {
    let section_val = deploy
        .get(Value::String(section.to_string()))
        .and_then(Value::as_mapping);
    let raw_val = section_val.and_then(|m| m.get(Value::String(key.to_string())));

    match raw_val {
        None | Some(Value::Null) => {
            if !required {
                return Ok(None);
            }
            Err(format!("Missing or invalid Deploy.{section}.{key}"))
        }
        Some(Value::String(text)) => {
            let trimmed = text.trim();
            if trimmed.is_empty() {
                if !required {
                    return Ok(None);
                }
                return Err(format!("Missing or invalid Deploy.{section}.{key}"));
            }
            let raw_path = PathBuf::from(trimmed);
            let joined = if raw_path.is_absolute() {
                normalize_path(&raw_path)
            } else {
                normalize_path(&root.join(raw_path))
            };
            if required && !joined.is_file() {
                return Err(format!(
                    "Deploy.{section}.{key} does not exist: {}",
                    joined.to_string_lossy()
                ));
            }
            Ok(Some(joined))
        }
        Some(_) => Err(format!("Missing or invalid Deploy.{section}.{key}")),
    }
}

pub fn normalize_path(path: &Path) -> PathBuf {
    let mut normalized = PathBuf::new();
    for component in path.components() {
        match component {
            Component::CurDir => {}
            Component::ParentDir => {
                normalized.pop();
            }
            other => normalized.push(other.as_os_str()),
        }
    }
    normalized
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::{SystemTime, UNIX_EPOCH};

    fn make_temp_dir(label: &str) -> PathBuf {
        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let dir = env::temp_dir().join(format!("oasx_runtime_test_{label}_{nanos}"));
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn loads_valid_oas_directory_and_builds_path_env() {
        let root = make_temp_dir("valid");
        fs::create_dir_all(root.join("config")).unwrap();
        fs::create_dir_all(root.join("deploy")).unwrap();
        fs::create_dir_all(root.join("toolkit/python")).unwrap();
        fs::create_dir_all(root.join("toolkit/git/bin")).unwrap();
        fs::create_dir_all(root.join("toolkit/adb")).unwrap();

        fs::write(root.join("deploy/installer.py"), "# installer").unwrap();
        fs::write(root.join("toolkit/python/python"), "").unwrap();
        fs::write(root.join("toolkit/git/bin/git"), "").unwrap();
        fs::write(root.join("toolkit/adb/adb"), "").unwrap();

        let yaml = r#"
Deploy:
  Python:
    PythonExecutable: ./toolkit/python/python
  Git:
    GitExecutable: ./toolkit/git/bin/git
  Adb:
    AdbExecutable: ./toolkit/adb/adb
"#;
        fs::write(root.join("config/deploy.yaml"), yaml).unwrap();

        let runtime = ServerRuntime::load(&root.to_string_lossy()).expect("should validate");
        assert!(runtime.python.ends_with("toolkit/python/python"));
        assert!(runtime.git.ends_with("toolkit/git/bin/git"));
        assert!(runtime.adb.as_ref().unwrap().ends_with("toolkit/adb/adb"));

        let unix_path = runtime.build_path_env(Some("/usr/bin"), ':');
        let parts: Vec<&str> = unix_path.split(':').collect();
        assert_eq!(parts.len(), 5);
        assert!(parts[1].ends_with("Scripts"));
        assert_eq!(parts[4], "/usr/bin");

        let win_path = runtime.build_path_env(Some("C:\\Windows"), ';');
        assert_eq!(win_path.split(';').count(), 5);

        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn rejects_missing_installer_or_deploy_yaml() {
        let root = make_temp_dir("missing");
        let err = ServerRuntime::load(&root.to_string_lossy()).unwrap_err();
        assert!(err.contains("Missing OAS file: config/deploy.yaml"));

        fs::create_dir_all(root.join("config")).unwrap();
        fs::write(root.join("config/deploy.yaml"), "Deploy: {}").unwrap();
        let err2 = ServerRuntime::load(&root.to_string_lossy()).unwrap_err();
        assert!(err2.contains("Missing OAS file: deploy/installer.py"));

        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn rejects_missing_required_python_executable() {
        let root = make_temp_dir("bad_python");
        fs::create_dir_all(root.join("config")).unwrap();
        fs::create_dir_all(root.join("deploy")).unwrap();
        fs::write(root.join("deploy/installer.py"), "").unwrap();
        fs::write(
            root.join("config/deploy.yaml"),
            "Deploy:\n  Python:\n    PythonExecutable: ./nope/python\n  Git:\n    GitExecutable: ./nope/git\n",
        )
        .unwrap();

        let err = ServerRuntime::load(&root.to_string_lossy()).unwrap_err();
        assert!(err.contains("Deploy.Python.PythonExecutable does not exist"));

        let _ = fs::remove_dir_all(&root);
    }
}
