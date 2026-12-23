import { formatBytes } from '../../engines/image-convert';
import { tx } from '../../i18n/ui';
import strokeAfter from '../../assets/art/stroke-after.webp';
import strokeBefore from '../../assets/art/stroke-before.webp';

/** File size before and after, as two painted strokes. Stroke length is in proportion to size. */
export function SizeChart({ before, after }: { before: number; after: number }) {
  const longest = Math.max(before, after, 1);
  const saved = before > 0 ? Math.round((1 - after / before) * 100) : 0;
  const rows = [
    { label: tx('Before'), bytes: before, paint: strokeBefore },
    { label: tx('After'), bytes: after, paint: strokeAfter }
  ];
  return (
    <figure className="jk-size-chart" data-testid="size-chart">
      <figcaption>
        {saved > 0 ? tx('{saved}% smaller', { saved }) : tx('No smaller than before')}
      </figcaption>
      <dl>
        {rows.map((row) => (
          <div key={row.label}>
            <dt>{row.label}</dt>
            <dd>
              <span
                className="jk-stroke"
                style={{ width: `calc((100% - 5.5rem) * ${row.bytes / longest})`, backgroundImage: `url(${row.paint})` }}
                aria-hidden="true"
              />
              <span>{formatBytes(row.bytes)}</span>
            </dd>
          </div>
        ))}
      </dl>
    </figure>
  );
}
