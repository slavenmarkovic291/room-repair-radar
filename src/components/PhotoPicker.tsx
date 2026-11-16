import { Camera, ImagePlus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { solid, type Tone } from '@/lib/dept-tone';

/**
 * The real native file input is stretched invisibly over each coloured button,
 * so the finger taps the input itself (no label forwarding, no synthetic clicks).
 * This is the most reliable pattern on iOS Safari, Android Chrome and in-app browsers.
 */
export function PhotoPicker({ id, photos, max, disabled, onAdd, onRemove, tone }: { id: string; photos: File[]; max: number; disabled: boolean; onAdd: (files: File[]) => void; onRemove: (index: number) => void; tone?: Tone }) {
  const off = disabled || photos.length >= max;
  const cls = cn('tone-fill relative min-h-12 flex-1 overflow-hidden whitespace-nowrap rounded-lg px-4 text-base font-medium sm:flex-none sm:min-w-40', off && 'opacity-50');
  const style = tone ? solid(tone) : undefined;
  const input = 'absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed';
  const change = (e: React.ChangeEvent<HTMLInputElement>) => { const files = Array.from(e.target.files ?? []); e.target.value = ''; onAdd(files); };
  return <div className="space-y-2">
    <div className="flex w-full flex-wrap gap-2">
      <div className={cls} style={style}>
        <Camera aria-hidden /><span>Take photo</span>
        <input id={`${id}-camera`} aria-label="Take photo" type="file" accept="image/*" capture="environment" disabled={off} className={input} onChange={change} />
      </div>
      <div className={cls} style={style}>
        <ImagePlus aria-hidden /><span>Choose photos</span>
        <input id={`${id}-library`} aria-label="Choose photos" type="file" accept="image/*,.heic,.heif" multiple disabled={off} className={input} onChange={change} />
      </div>
    </div>
    {photos.length >= max && max > 0 && <p className="text-xs text-muted-foreground">Photo limit reached.</p>}
    {photos.length > 0 && <ul className="space-y-1">{photos.map((file, i) => <li key={`${file.name}-${i}`} className="flex items-center justify-between gap-2 text-sm"><span className="min-w-0 truncate">{file.name || `Photo ${i + 1}`}</span><Button type="button" variant="ghost" size="icon" aria-label={`Remove photo ${i + 1}`} disabled={disabled} onClick={() => onRemove(i)}><X className="size-4" /></Button></li>)}</ul>}
  </div>;
}
