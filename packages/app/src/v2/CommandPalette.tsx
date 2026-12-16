import { useEffect, useId, useRef, useState } from "react";
import { ArrowRight, Search } from "lucide-react";
import { useAppLanguage } from "@/contexts/AppLanguageContext";
import type { FeatureAccessUser } from "@/lib/featureControl";
import { visibleNavigation, type Page } from "./navigation";
import { Modal } from "./ui";

type Props = { user?: FeatureAccessUser | null; onNavigate: (page: Page) => void };

function searchKey(value: string) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
}

function NavigationResults({ user, onNavigate, onClose }: Props & { onClose: () => void }) {
  const { messages, text } = useAppLanguage();
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(0);
  const listId = useId();
  const selectedRef = useRef<HTMLButtonElement>(null);
  const matches = visibleNavigation(user).flatMap(group => group.items)
    .filter(item => searchKey(messages.navigation[item.id]).includes(searchKey(query)));
  const index = Math.min(selected, Math.max(0, matches.length - 1));
  const item = matches[index];
  const label = text("Ir para", "Go to");

  function choose(page: Page) {
    onClose();
    onNavigate(page);
  }

  useEffect(() => {
    selectedRef.current?.scrollIntoView({ block: "nearest" });
  }, [index, query]);

  return (
    <Modal title={label} onClose={onClose}>
      <label className="orbital-command-search">
        <Search size={16} aria-hidden="true" />
        <input data-dialog-initial-focus role="combobox" aria-label={text("Pesquisar páginas", "Search pages")}
          aria-autocomplete="list" aria-expanded="true" aria-controls={listId}
          aria-activedescendant={item ? `${listId}-${item.id}` : undefined}
          value={query} onChange={(event) => { setQuery(event.target.value); setSelected(0); }}
          placeholder={text("Pesquisar páginas…", "Search pages…")}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing || matches.length === 0) return;
            if (event.key === "Enter" && item) {
              event.preventDefault();
              choose(item.id);
            } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              event.preventDefault();
              const step = event.key === "ArrowDown" ? 1 : -1;
              setSelected((index + step + matches.length) % matches.length);
            }
          }} />
      </label>
      <div id={listId} className="orbital-command-results" role="listbox" aria-label={label}>
        {matches.map(({ id, icon: Icon }, row) => (
          <button type="button" key={id} id={`${listId}-${id}`} ref={row === index ? selectedRef : undefined}
            role="option" aria-selected={row === index} tabIndex={-1} onClick={() => choose(id)}>
            <Icon size={16} aria-hidden="true" />
            <span>{messages.navigation[id]}</span>
            <ArrowRight size={14} aria-hidden="true" />
          </button>
        ))}
      </div>
      {matches.length === 0 && <p className="orbital-command-empty" role="status">{text("Nenhuma página corresponde à pesquisa.", "No pages match your search.")}</p>}
    </Modal>
  );
}

export default function CommandPalette({ user, onNavigate }: Props) {
  const { text } = useAppLanguage();
  const [open, setOpen] = useState(false);
  const label = text("Ir para", "Go to");
  useEffect(() => {
    const show = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || event.repeat || !event.ctrlKey || event.metaKey
        || event.altKey || event.shiftKey || event.key.toLowerCase() !== "k" || document.querySelector("dialog[open]")) return;
      event.preventDefault();
      setOpen(true);
    };
    window.addEventListener("keydown", show);
    return () => window.removeEventListener("keydown", show);
  }, []);

  return (
    <>
      <button className="icon-button" type="button" aria-label={label} aria-haspopup="dialog"
        aria-keyshortcuts="Control+K" title={`${label} (Ctrl+K)`} onClick={() => setOpen(true)}>
        <Search size={17} aria-hidden="true" />
      </button>
      {open && <NavigationResults user={user} onNavigate={onNavigate} onClose={() => setOpen(false)} />}
    </>
  );
}
