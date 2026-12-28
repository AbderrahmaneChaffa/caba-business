import { useRef, useState, type ReactNode } from 'react';
import { ImagePlus } from 'lucide-react';
import { Button } from './Button';
import { shrinkImage } from '../utils/shrinkImage';

interface PictureInputProps {
  label: string;
  /** Plusieurs photos à la suite. */
  multiple?: boolean;
  disabled?: boolean;
  /** Reçoit l'image déjà réduite. Affiche elle-même une erreur, et rend faux pour arrêter la suite. */
  onPicture: (picture: Blob) => Promise<boolean>;
  children?: ReactNode;
}

/** Choix d'une photo, réduite sur l'appareil avant l'envoi. */
export function PictureInput({
  label,
  multiple = false,
  disabled,
  onPicture,
  children,
}: PictureInputProps) {
  const input = useRef<HTMLInputElement>(null);
  const [sending, setSending] = useState(false);

  const send = async (files: File[]) => {
    setSending(true);
    for (const file of files) if (!(await onPicture(await shrinkImage(file)))) break;
    setSending(false);
    // Permet de choisir de nouveau le même fichier
    if (input.current) input.current.value = '';
  };

  return (
    <>
      <Button
        variant="outline"
        loading={sending}
        disabled={disabled}
        onClick={() => input.current?.click()}
      >
        {children ?? (
          <>
            {!sending && <ImagePlus className="h-4 w-4" aria-hidden="true" />}
            {label}
          </>
        )}
      </Button>
      <input
        ref={input}
        type="file"
        tabIndex={-1}
        multiple={multiple}
        aria-label={label}
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          if (files.length > 0) void send(files);
        }}
      />
    </>
  );
}
