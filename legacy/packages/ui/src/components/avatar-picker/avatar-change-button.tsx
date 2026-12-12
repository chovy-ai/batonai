import { type MouseEvent, memo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { ImagePlus } from '../../icons';
import { Button } from '../button/button';
import { Popover } from '../popover/popover';

export const AvatarChangeButton = memo(function AvatarChangeButton({
  emoji,
  emojis,
  loading,
  onChooseImage,
  onChooseEmoji,
}: {
  emoji?: string;
  emojis: readonly string[];
  loading: boolean;
  onChooseImage: () => void;
  onChooseEmoji: (emoji: string) => void;
}) {
  const t = useTranslator(uiMessages);
  const [open, setOpen] = useState(false);
  const upload = usePersistCallback(() => {
    setOpen(false);
    onChooseImage();
  });
  const choose = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const option = event.currentTarget.dataset.emoji;
    if (option) {
      onChooseEmoji(option);
    }
  });
  const trigger = (
    <Button
      size="default"
      disabled={loading}
      aria-busy={loading}
      onClick={emojis.length ? undefined : upload}
    >
      <ImagePlus aria-hidden="true" />
      {loading ? t('avatarOpeningImage') : t('avatarChange')}
    </Button>
  );
  if (!emojis.length) {
    return trigger;
  }
  return (
    <Popover
      label={t('avatarChange')}
      trigger={trigger}
      align="end"
      open={open}
      onOpenChange={setOpen}
      padding="none"
    >
      <div className="w-72 p-1">
        <Button variant="ghost" size="sm" onClick={upload}>
          <ImagePlus aria-hidden="true" />
          {t('avatarUploadImage')}
        </Button>
        <div className="mt-1 ring-shadow-divider-top p-1">
          <p className="px-1 py-1 text-caption font-medium text-muted-foreground">Emoji</p>
          <div className="grid grid-cols-8 gap-0.5">
            {emojis.map((option) => (
              <Button
                key={option}
                data-emoji={option}
                aria-pressed={emoji === option}
                variant={emoji === option ? 'selected' : 'ghost'}
                size="icon-sm"
                onClick={choose}
              >
                <span className="text-section">{option}</span>
              </Button>
            ))}
          </div>
        </div>
      </div>
    </Popover>
  );
});
