import { useService } from '@batonai/bedrock/di/react';
import { cn, usePersistCallback, useTranslator } from '@batonai/ui';
import { Badge, Button, ScrollArea } from '@batonai/ui/components';
import { Bot, FolderGit2, UserRound } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { type MouseEvent, useMemo } from 'react';
import { IMemoryService, type MemoryOwnerKind, type MemoryStore } from '../memory/memory.interface';
import { formatMemoryBytes, OWNER_KIND_ORDER, storeKeyOf } from './memory-format';
import { memoryMessages } from './memory-i18n';

function OwnerIcon({ kind }: { readonly kind: MemoryOwnerKind }) {
  if (kind === 'user') {
    return <UserRound className="size-3.5 shrink-0 text-muted-foreground" />;
  }
  if (kind === 'repository') {
    return <FolderGit2 className="size-3.5 shrink-0 text-muted-foreground" />;
  }
  return <Bot className="size-3.5 shrink-0 text-muted-foreground" />;
}

export const MemoryStoreList = observer(function MemoryStoreList() {
  const memory = useService(IMemoryService);
  const t = useTranslator(memoryMessages);

  const grouped = useMemo(() => {
    const map = new Map<MemoryOwnerKind, MemoryStore[]>();
    for (const kind of OWNER_KIND_ORDER) {
      map.set(kind, []);
    }
    for (const store of memory.model.stores) {
      map.get(store.ownerKind)?.push(store);
    }
    return OWNER_KIND_ORDER.map((kind) => ({
      kind,
      stores: map.get(kind) ?? [],
    })).filter((group) => group.stores.length > 0);
  }, [memory.model.stores]);

  const handleStoreClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const ownerKind = event.currentTarget.dataset.ownerKind as MemoryOwnerKind | undefined;
    const ownerId = event.currentTarget.dataset.ownerId;
    if (ownerKind && ownerId) {
      void memory.selectStore(ownerKind, ownerId);
    }
  });

  const groupLabel = (kind: MemoryOwnerKind) => {
    if (kind === 'user') {
      return t('ownerUser');
    }
    if (kind === 'repository') {
      return t('ownerRepository');
    }
    return t('ownerAgent');
  };

  return (
    <ScrollArea className="h-full">
      <div className="flex flex-col gap-4 p-3">
        {grouped.map((group) => (
          <section key={group.kind} className="flex flex-col gap-1">
            <div className="px-2 text-2xs font-medium tracking-wide text-muted-foreground uppercase">
              {groupLabel(group.kind)}
            </div>
            {group.stores.map((store) => {
              const key = storeKeyOf(store.ownerKind, store.ownerId);
              const selected = memory.model.selectedStoreKey === key;
              const label =
                store.ownerKind === 'user' &&
                (store.ownerId === 'local' || store.ownerId === 'default')
                  ? t('defaultUserLabel')
                  : store.ownerId;
              return (
                <Button
                  key={key}
                  variant="ghost"
                  data-owner-kind={store.ownerKind}
                  data-owner-id={store.ownerId}
                  onClick={handleStoreClick}
                  className={cn(
                    'flex h-auto w-full flex-col items-stretch gap-1 rounded-md px-2.5 py-2 text-left font-normal',
                    selected
                      ? 'bg-accent text-accent-foreground'
                      : '[:hover,[data-pressed]]:bg-accent/50',
                  )}
                >
                  <div className="flex items-center gap-2">
                    <OwnerIcon kind={store.ownerKind} />
                    <span className="min-w-0 flex-1 truncate text-sm font-medium">{label}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 pl-5 text-2xs text-muted-foreground">
                    <span>{t('fileCount', { count: store.fileCount })}</span>
                    <span>·</span>
                    <span>{formatMemoryBytes(store.totalBytes)}</span>
                    {store.pendingNotes > 0 ? (
                      <Badge variant="info" size="sm">
                        {t('pendingNotes', { count: store.pendingNotes })}
                      </Badge>
                    ) : null}
                    {store.pendingMarks > 0 ? (
                      <Badge variant="warning" size="sm">
                        {t('pendingMarks', { count: store.pendingMarks })}
                      </Badge>
                    ) : null}
                    {store.lastDreamingStatus === 'failed' ? (
                      <Badge variant="error" size="sm">
                        {t('dreamingStatusFailed')}
                      </Badge>
                    ) : null}
                  </div>
                </Button>
              );
            })}
          </section>
        ))}
      </div>
    </ScrollArea>
  );
});
