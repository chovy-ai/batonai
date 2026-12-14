import { usePersistCallback } from '@batonai/ui';
import { useMemo, useState } from 'react';
import type {
  IPullRequestService,
  PullRequestListPreferences,
  PullRequestSavedView,
} from '../pull-request/contract/pull-request.interface';

function savedViewKey(prefs: PullRequestListPreferences): string {
  return JSON.stringify({ ...prefs, labels: [...prefs.labels].sort() });
}

export function usePullRequestSavedViews(service: IPullRequestService) {
  const { savedViews, preferences } = service.model.list;
  const [selectedViewId, setSelectedViewId] = useState<string | null>(null);

  const activeView = useMemo(() => {
    const byId = savedViews.find((view) => view.id === selectedViewId);
    if (byId) {
      return byId;
    }
    const currentKey = savedViewKey(preferences);
    return savedViews.find((view) => savedViewKey(view.preferences) === currentKey);
  }, [preferences, savedViews, selectedViewId]);

  const modified =
    activeView !== undefined && savedViewKey(activeView.preferences) !== savedViewKey(preferences);

  const items = useMemo(
    () => savedViews.map((view) => ({ id: view.id, name: view.name })),
    [savedViews],
  );

  const onSelectView = usePersistCallback((id: string) => {
    const target = service.model.list.savedViews.find((view) => view.id === id);
    if (!target) {
      return;
    }
    setSelectedViewId(id);
    service.setListFilters(target.preferences);
  });

  const onCreateView = usePersistCallback((name: string) => {
    const id =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `view-${Date.now()}`;
    const nextView: PullRequestSavedView = {
      id,
      name,
      preferences: service.model.list.preferences,
    };
    service.saveSavedViews([...service.model.list.savedViews, nextView]);
    setSelectedViewId(id);
  });

  const onUpdateView = usePersistCallback((id: string) => {
    const current = service.model.list.preferences;
    service.saveSavedViews(
      service.model.list.savedViews.map((view) =>
        view.id === id ? { ...view, preferences: current } : view,
      ),
    );
  });

  const onRenameView = usePersistCallback((id: string, name: string) => {
    service.saveSavedViews(
      service.model.list.savedViews.map((view) => (view.id === id ? { ...view, name } : view)),
    );
  });

  const onDeleteView = usePersistCallback((id: string) => {
    service.saveSavedViews(service.model.list.savedViews.filter((view) => view.id !== id));
    if (selectedViewId === id) {
      setSelectedViewId(null);
    }
  });

  return {
    items,
    activeViewId: activeView?.id ?? null,
    modified,
    onSelectView,
    onCreateView,
    onUpdateView,
    onRenameView,
    onDeleteView,
  };
}
