import type { MouseEvent } from 'react';
import { useT } from '../../i18n';
import { CATEGORY_METAS, getToolsByCategory } from '../../tools/registry';
import { Grass } from '../../paint/Grass';
import { buildRoutePath, withBasePath } from '../../utils/router';

export function SiteFooter({ onNavigate }: { onNavigate: (canonicalPath: string) => void }) {
  const { t, toolMeta, locale } = useT();
  const link = (path: string, label: string) => (
    <a
      key={path}
      href={withBasePath(buildRoutePath(path, locale))}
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
        <nav aria-label={t('nav.footerLabel')} className="jk-footer-links">
          {CATEGORY_METAS.map((meta) => (
            <div key={meta.id}>
              <h2>{t(`categories.${meta.id}.name`)}</h2>
              {getToolsByCategory(meta.id).map((tool) => link(`/tools/${tool.slug}/`, toolMeta(tool.slug).name))}
            </div>
          ))}
          <div>
            <h2>{t('nav.brand')}</h2>
            {link('/favorites/', t('nav.saved'))}
            {link('/settings/', t('nav.settings'))}
            {link('/privacy/', t('nav.privacy'))}
          </div>
        </nav>
      </div>
    </footer>
  );
}
