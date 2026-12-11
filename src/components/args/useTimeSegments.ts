import { ref } from "vue";

export interface TimeSegmentDef {
  key: string;
  min: number;
  max: number;
  len: number;
  get: () => number;
  set: (v: number) => void;
}

export interface UseTimeSegmentsOptions {
  segments: TimeSegmentDef[];
  onCommit: () => void;
  onOpenPopover: () => void;
  onPasteText?: (text: string) => boolean;
}

export function useTimeSegments(options: UseTimeSegmentsOptions) {
  const segRefs = ref<Array<HTMLElement | null>>([]);
  const dirty = ref(false);
  let digitBuf = "";
  let lastSegIdx = -1;

  function setSegRef(idx: number, el: unknown): void {
    segRefs.value[idx] = (el as HTMLElement | null) ?? null;
  }

  function focusSegment(idx: number): void {
    const clamped = Math.max(0, Math.min(options.segments.length - 1, idx));
    digitBuf = "";
    lastSegIdx = clamped;
    segRefs.value[clamped]?.focus();
  }

  function clampWrap(val: number, min: number, max: number): number {
    if (val > max) return min;
    if (val < min) return max;
    return val;
  }

  function handleSegFocus(idx: number): void {
    digitBuf = "";
    lastSegIdx = idx;
  }

  function handleSegKeydown(idx: number, event: KeyboardEvent): void {
    const seg = options.segments[idx];
    if (!seg) return;

    if (event.altKey && event.key === "ArrowDown") {
      event.preventDefault();
      options.onOpenPopover();
      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      digitBuf = "";
      seg.set(clampWrap(seg.get() + 1, seg.min, seg.max));
      dirty.value = true;
      return;
    }

    if (event.key === "ArrowDown") {
      event.preventDefault();
      digitBuf = "";
      seg.set(clampWrap(seg.get() - 1, seg.min, seg.max));
      dirty.value = true;
      return;
    }

    if (event.key === "ArrowRight") {
      event.preventDefault();
      if (idx < options.segments.length - 1) {
        focusSegment(idx + 1);
      }
      return;
    }

    if (event.key === "ArrowLeft") {
      event.preventDefault();
      if (idx > 0) {
        focusSegment(idx - 1);
      }
      return;
    }

    if (event.key === "Enter") {
      event.preventDefault();
      digitBuf = "";
      dirty.value = false;
      options.onCommit();
      return;
    }

    if (event.key === "Backspace" || event.key === "Delete") {
      event.preventDefault();
      digitBuf = "";
      seg.set(seg.min);
      dirty.value = true;
      return;
    }

    if (/^\d$/.test(event.key) && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      if (lastSegIdx !== idx) {
        digitBuf = "";
        lastSegIdx = idx;
      }
      const nextBuf = (digitBuf + event.key).slice(-seg.len);
      const parsed = Number.parseInt(nextBuf, 10);

      if (nextBuf.length >= seg.len) {
        seg.set(Math.min(seg.max, Math.max(seg.min, parsed)));
        dirty.value = true;
        digitBuf = "";
        if (idx < options.segments.length - 1) {
          focusSegment(idx + 1);
        }
      } else {
        // Check if appending another digit could ever be <= max
        const minWithNextDigit = parsed * 10;
        if (seg.len === 2 && minWithNextDigit > seg.max) {
          seg.set(Math.min(seg.max, Math.max(seg.min, parsed)));
          dirty.value = true;
          digitBuf = "";
          if (idx < options.segments.length - 1) {
            focusSegment(idx + 1);
          }
        } else {
          digitBuf = nextBuf;
          seg.set(Math.min(seg.max, Math.max(seg.min, parsed)));
          dirty.value = true;
        }
      }
    }
  }

  function handleContainerFocusOut(event: FocusEvent, rootEl: HTMLElement | null): void {
    const next = event.relatedTarget as Node | null;
    if (rootEl && next && rootEl.contains(next)) return;
    digitBuf = "";
    if (dirty.value) {
      dirty.value = false;
      options.onCommit();
    }
  }

  function handlePaste(event: ClipboardEvent): void {
    const text = event.clipboardData?.getData("text") ?? "";
    if (!text || !options.onPasteText) return;
    if (options.onPasteText(text.trim())) {
      event.preventDefault();
      digitBuf = "";
      dirty.value = false;
      options.onCommit();
    }
  }

  function markClean(): void {
    dirty.value = false;
    digitBuf = "";
  }

  return {
    setSegRef,
    focusSegment,
    handleSegFocus,
    handleSegKeydown,
    handleContainerFocusOut,
    handlePaste,
    markClean,
  };
}
