import type { MouseEvent } from 'react';
import { CATEGORY_METAS } from '../../tools/groups';
import { getToolsByCategory } from '../../tools/registry';
import { Grass } from '../../paint/Grass';
import { withBasePath } from '../../utils/router';

export function SiteFooter({ onNavigate }: { onNavigate: (canonicalPath: string) => void }) {
  const link = (path: string, label: string) => (
    <a
      key={path}
      href={withBasePath(path)}
      onClick={(event: MouseEvent) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey) return;
        event.preventDefault();
        onNavigate(path);
      }}
    >
      {label}
    </a>
  );

  return (
    <footer className="jk-footer">
      <Grass />
      <div className="jk-wrap">
        <nav aria-label="All tools" className="jk-footer-links">
          {CATEGORY_METAS.map((meta) => (
            <div key={meta.id}>
              <h2>{meta.name}</h2>
              {getToolsByCategory(meta.id).map((tool) => link(`/tools/${tool.slug}/`, tool.name))}
            </div>
          ))}
          <div>
            <h2>LeelKit</h2>
            {link('/favorites/', 'Your tools')}
            {link('/settings/', 'Settings')}
            {link('/privacy/', 'Privacy')}
          </div>
        </nav>
      </div>
    </footer>
  );
}
