import { nextTick, onMounted, onUnmounted, ref, type Ref } from "vue";

export interface PopoverPosition {
  top: string;
  left: string;
}

export function usePickerPopover(
  triggerRef: Ref<HTMLElement | null>,
  popoverRef: Ref<HTMLElement | null>
) {
  const isOpen = ref(false);
  const pos = ref<PopoverPosition>({ top: "0px", left: "0px" });

  function updatePosition(): void {
    const anchor = triggerRef.value;
    const pop = popoverRef.value;
    if (!anchor || !pop) return;

    const r = anchor.getBoundingClientRect();
    const pr = pop.getBoundingClientRect();
    const margin = 10;

    let left = Math.min(r.left, window.innerWidth - pr.width - margin);
    if (r.right - pr.width > margin && r.left + pr.width > window.innerWidth - margin) {
      left = r.right - pr.width;
    }
    let top = r.bottom + 6;
    if (top + pr.height > window.innerHeight - margin) {
      top = Math.max(margin, r.top - pr.height - 6);
    }

    pos.value = {
      left: `${Math.max(margin, Math.round(left))}px`,
      top: `${Math.round(top)}px`,
    };
  }

  function scrollActiveIntoView(): void {
    const pop = popoverRef.value;
    if (!pop) return;
    pop.querySelectorAll<HTMLElement>(".tp-list").forEach((list) => {
      const active = list.querySelector<HTMLElement>(".tp-opt--active");
      if (active) {
        list.scrollTop = Math.max(0, active.offsetTop - list.clientHeight / 2 + active.offsetHeight / 2);
      }
    });
  }

  async function open(): Promise<void> {
    isOpen.value = true;
    await nextTick();
    updatePosition();
  }

  function close(restoreFocus = false): void {
    if (!isOpen.value) return;
    isOpen.value = false;
    if (restoreFocus) {
      void nextTick(() => triggerRef.value?.focus());
    }
  }

  function toggle(): void {
    if (isOpen.value) {
      close(false);
    } else {
      void open();
    }
  }

  function handleMouseDown(event: MouseEvent): void {
    if (!isOpen.value) return;
    const target = event.target as Node | null;
    if (!target) return;
    if (triggerRef.value?.contains(target)) return;
    if (popoverRef.value?.contains(target)) return;
    close(false);
  }

  function handleKeyDown(event: KeyboardEvent): void {
    if (isOpen.value && event.key === "Escape") {
      event.preventDefault();
      close(true);
    }
  }

  function handleResize(): void {
    if (isOpen.value) {
      updatePosition();
    }
  }

  onMounted(() => {
    document.addEventListener("mousedown", handleMouseDown);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", handleResize);
  });

  onUnmounted(() => {
    document.removeEventListener("mousedown", handleMouseDown);
    document.removeEventListener("keydown", handleKeyDown);
    window.removeEventListener("resize", handleResize);
  });

  return {
    isOpen,
    pos,
    open,
    close,
    toggle,
    updatePosition,
    scrollActiveIntoView,
  };
}
