"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { usePathname, useRouter } from "next/navigation";
import styles from "./GlobalAIChat.module.css";

const routesWithoutAssistant = ["/login", "/onboarding", "/plan"];

export function isHiddenRoute(pathname: string) {
  return routesWithoutAssistant.some((route) => pathname === route || pathname.startsWith(route + "/"));
}

const suggestions = [
  { icon: "✈", label: "7 days in Japan", prompt: "Plan a 7-day Japan trip" },
  { icon: "❄", label: "Snow getaway in December", prompt: "Snow getaway in December" },
  { icon: "☀", label: "Island escape for 5", prompt: "Island escape for 5 people" },
];

export default function GlobalAIChat() {
  const pathname = usePathname();
  if (isHiddenRoute(pathname)) return null;
  return <AssistantPill />;
}

/**
 * A small floating pill. It grows into a prompt box on hover (mouse), focus
 * (keyboard) or tap (touch), and shrinks back when the pointer leaves, unless
 * the person is typing. ⌘K / Ctrl+K opens it from anywhere.
 */
function AssistantPill() {
  const router = useRouter();
  const [hovered, setHovered] = useState(false);
  const [pinned, setPinned] = useState(false); // opened by tap, keyboard or ⌘K
  const [text, setText] = useState("");
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const leaveTimer = useRef(0);

  const open = hovered || pinned || text.length > 0;

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPinned(true);
        window.setTimeout(() => inputRef.current?.focus(), 60);
      } else if (event.key === "Escape") {
        setPinned(false);
        setHovered(false);
        inputRef.current?.blur();
      }
    }
    function onPointerDown(event: PointerEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setPinned(false);
    }
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onPointerDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onPointerDown);
      window.clearTimeout(leaveTimer.current);
    };
  }, []);

  function go(prompt: string) {
    const clean = prompt.trim();
    if (!clean) return;
    router.push(`/plan?q=${encodeURIComponent(clean)}`);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    go(text);
  }

  const finePointer = () => window.matchMedia("(hover: hover) and (pointer: fine)").matches;

  return (
    <div className={styles.host}>
      <div
        ref={rootRef}
        className={styles.pill}
        data-open={open ? "true" : "false"}
        onPointerEnter={() => {
          if (!finePointer()) return;
          window.clearTimeout(leaveTimer.current);
          setHovered(true);
        }}
        onPointerLeave={() => {
          if (!finePointer()) return;
          // A short grace period stops it snapping shut when the pointer grazes the edge.
          leaveTimer.current = window.setTimeout(() => setHovered(false), 220);
        }}
        onFocus={() => setPinned(true)}
      >
        <button
          type="button"
          className={styles.collapsed}
          onClick={() => {
            setPinned(true);
            window.setTimeout(() => inputRef.current?.focus(), 80);
          }}
          aria-label="Open VOYAGE AI travel planner"
          aria-expanded={open}
          tabIndex={open ? -1 : 0}
        >
          <span className={styles.spark} aria-hidden="true">✧</span>
          <span className={styles.collapsedLabel}>Plan with VOYAGE AI</span>
          <kbd className={styles.kbd} aria-hidden="true">⌘K</kbd>
        </button>

        <div className={styles.expanded} aria-hidden={!open} role="search" aria-label="VOYAGE AI travel assistant">
          <div className={styles.chips}>
            {suggestions.map((item) => (
              <button type="button" key={item.label} tabIndex={open ? 0 : -1} onClick={() => go(item.prompt)}>
                <span aria-hidden="true">{item.icon}</span>
                {item.label}
              </button>
            ))}
          </div>
          <form className={styles.form} onSubmit={submit}>
            <span className={styles.spark} aria-hidden="true">✧</span>
            <input
              ref={inputRef}
              value={text}
              onChange={(event) => setText(event.target.value)}
              placeholder="Where, when, and who's coming?"
              aria-label="Describe your trip"
              autoComplete="off"
              spellCheck={false}
              tabIndex={open ? 0 : -1}
            />
            <button type="submit" className={styles.send} disabled={!text.trim()} aria-label="Start planning" tabIndex={open ? 0 : -1}>
              →
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
