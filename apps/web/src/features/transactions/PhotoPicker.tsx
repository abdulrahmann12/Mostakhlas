import { ImagePlus, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useI18n } from '../../shared/i18n/index.tsx';
import { useToast } from '../../shared/ui/feedback.tsx';
import { shrink } from './photos.ts';

export function PhotoAdd({ onAdd }: { onAdd: (photos: Blob[]) => void }) {
  const { t } = useI18n(), toast = useToast();
  return (
    <label className="photo-add"><ImagePlus />{t.tx.photo}
      <input type="file" accept="image/*" multiple onChange={async (e) => { const input = e.currentTarget, files = [...(input.files ?? [])]; try { onAdd(await Promise.all(files.map(shrink))); } catch { toast(t.tx.photoBad); } input.value = ''; }} />
    </label>
  );
}
/** Photos chosen before the transaction is saved. */
export function PhotoPicker({ photos, onChange }: { photos: Blob[]; onChange: (photos: Blob[]) => void }) {
  return <div className="fields" style={{ gap: 10 }}>{photos.length > 0 && <div className="photos">{photos.map((p, i) => <Chosen key={i} photo={p} n={i + 1} onRemove={() => onChange(photos.filter((x) => x !== p))} />)}</div>}{photos.length < 6 && <PhotoAdd onAdd={(more) => onChange([...photos, ...more].slice(0, 6))} />}</div>;
}
function Chosen({ photo, n, onRemove }: { photo: Blob; n: number; onRemove: () => void }) {
  const { t } = useI18n(), [url, setUrl] = useState<string>();
  useEffect(() => { const next = URL.createObjectURL(photo); setUrl(next); return () => URL.revokeObjectURL(next); }, [photo]);
  return <div><img src={url} alt={t.tx.photoN(n)} /><button type="button" className="icon" aria-label={`${t.tx.removePhoto} ${n}`} onClick={onRemove}><X /></button></div>;
}
