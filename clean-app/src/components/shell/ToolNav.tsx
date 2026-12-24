import { useEffect, useRef, type KeyboardEvent } from 'react';
import type { ToolDefinition } from '../../types/tool';
import { getSectionName, useT } from '../../i18n';
import { modeOf } from '../../tools/groups';
import { prefetchTool } from '../../tools/registry';
import { buildRoutePath, withBasePath } from '../../utils/router';

interface NavLinksProps {
  label: string;
  items: Array<{ slug: string; name: string; active: boolean }>;
  className: string;
  linkClassName: string;
  onNavigate: (canonicalPath: string) => void;
}

// Each item has its own URL, so the items are links in a navigation landmark.
// Arrow keys, Home and End move between them.
function NavLinks({ label, items, className, linkClassName, onNavigate }: NavLinksProps) {
  const { locale } = useT();
  const listRef = useRef<HTMLUListElement>(null);
  const activeIndex = items.findIndex((item) => item.active);

  // On phones the items sit in one row that scrolls sideways. Keep the active one in view.
  useEffect(() => {
    const list = listRef.current;
    const item = list?.children[activeIndex] as HTMLElement | undefined;
    if (!list || !item || list.scrollWidth <= list.clientWidth) return;
    list.scrollLeft = item.offsetLeft - (list.clientWidth - item.offsetWidth) / 2;
  }, [activeIndex]);

  const onKeyDown = (event: KeyboardEvent<HTMLUListElement>) => {
    let next = -1;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      next = (activeIndex + 1) % items.length;
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      next = (activeIndex - 1 + items.length) % items.length;
    } else if (event.key === 'Home') {
      next = 0;
    } else if (event.key === 'End') {
      next = items.length - 1;
    }
    if (next < 0) return;
    event.preventDefault();
    onNavigate(`/tools/${items[next].slug}/`);
    requestAnimationFrame(() => {
      listRef.current?.querySelectorAll<HTMLAnchorElement>('a')[next]?.focus();
    });
  };

  return (
    <nav aria-label={label} className="min-w-0">
      <ul ref={listRef} onKeyDown={onKeyDown} className={`relative ${className}`}>
        {items.map(({ slug, name, active }) => (
          <li key={slug} className="shrink-0">
            <a
              href={withBasePath(buildRoutePath(`/tools/${slug}/`, locale))}
              aria-current={active ? 'page' : undefined}
              onMouseEnter={() => prefetchTool(slug)}
              onClick={(event) => {
                // Let modified clicks open a new tab; a plain click switches in place.
                if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
                event.preventDefault();
                if (!active) onNavigate(`/tools/${slug}/`);
              }}
              className={linkClassName}
            >
              {name}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** A section with more modes than this shows them in a menu instead of a row of buttons. */
const MAX_MODE_BUTTONS = 4;

export interface ToolNavProps {
  tool: ToolDefinition;
  activeMode: string;
  onNavigate: (canonicalPath: string) => void;
}

/** Tabs for the tool's sections, then a picker for the modes of the open section. */
export function ToolNav({ tool, activeMode, onNavigate }: ToolNavProps) {
  const { t, modeMeta, toolMeta, locale } = useT();
  const sections = Object.entries(tool.sections ?? {});
  const listedMode = modeOf(activeMode);
  const current = sections.find(([, modes]) => modes.includes(listedMode)) ?? sections[0];
  if (!current) return null;
  const [currentId, modes] = current;
  if (sections.length < 2 && modes.length < 2) return null;

  return (
    <div className="mb-5 space-y-3.5">
      {sections.length > 1 && (
        <NavLinks
          label={toolMeta(tool.slug).name}
          items={sections.map(([id, [first]]) => ({
            slug: first,
            name: getSectionName(tool.slug, id, locale),
            active: id === currentId
          }))}
          className="jk-tabs"
          linkClassName="jk-tab"
          onNavigate={onNavigate}
        />
      )}
      {modes.length > MAX_MODE_BUTTONS ? (
        <label className="block text-[0.8125rem] font-medium">
          <span className="sr-only">{t('toolShell.optionLabel')}</span>
          <select
            title={t('toolShell.optionLabel')}
            value={listedMode}
            onChange={(event) => onNavigate(`/tools/${event.target.value}/`)}
            className="jk-select min-w-0 max-w-full"
          >
            {modes.map((slug) => (
              <option key={slug} value={slug}>
                {modeMeta(slug).name}
              </option>
            ))}
          </select>
        </label>
      ) : modes.length > 1 ? (
        <NavLinks
          label={t('toolShell.optionLabel')}
          items={modes.map((slug) => ({
            slug,
            name: modeMeta(slug).name,
            active: slug === listedMode
          }))}
          className="flex gap-2 overflow-x-auto sm:flex-wrap"
          linkClassName="jk-choice"
          onNavigate={onNavigate}
        />
      ) : null}
    </div>
  );
}
