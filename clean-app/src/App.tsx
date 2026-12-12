import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useMediaQuery } from './utils/use-media-query';
import type { LocaleCode, ParsedRoute } from './types/tool';
import { loadLocaleBundle, setLocale, useT } from './i18n';
import {
  consumePendingHandoff,
  createFileFromPastedText
} from './state/file-handoff';
import {
  setSavedLocale,
  usePreferences
} from './state/preferences';
import {
  ensureAllBatchesRegistered,
  getToolBySlug
} from './tools/registry';
import { isExtensionRuntime } from './utils/assets';
import { buildHref, buildRoutePath, parseRoutePath, stripBasePath, withBasePath } from './utils/router';
import { AppLayout } from './components/layout/AppLayout';
import { CommandPaletteDialog } from './components/modals/CommandPaletteDialog';
import { UniversalFileDialog } from './components/modals/UniversalFileDialog';
import { CategoryPage } from './components/pages/CategoryPage';
import { FavoritesPage } from './components/pages/FavoritesPage';
import { HomePage } from './components/pages/HomePage';
import { NotFoundPage } from './components/pages/NotFoundPage';
import { PrivacyPage } from './components/pages/PrivacyPage';
import { RecentPage } from './components/pages/RecentPage';
import { SettingsPage } from './components/pages/SettingsPage';
import { ToolShell, ToolTopBarHeader } from './components/shell/ToolShell';

function useHashMode(): boolean {
  return (
    (typeof __BUILD_TARGET__ !== 'undefined' && __BUILD_TARGET__ === 'ext') ||
    isExtensionRuntime()
  );
}

function readCurrentRawPath(hashMode: boolean): string {
  if (typeof window === 'undefined') return '/';
  if (hashMode) {
    const hash = window.location.hash.replace(/^#/, '');
    return hash.startsWith('/') ? hash : `/${hash}`;
  }
  return stripBasePath(window.location.pathname || '/');
}

export default function App() {
  const hashMode = useHashMode();
  const { locale: savedLocale } = usePreferences();
  const { t, toolMeta, modeMeta } = useT();

  const [rawPath, setRawPath] = useState<string>(() => readCurrentRawPath(hashMode));
  const [batchesVersion, setBatchesVersion] = useState(0);

  const route: ParsedRoute = useMemo(
    () => parseRoutePath(rawPath, savedLocale),
    [rawPath, savedLocale]
  );

  // Sync explicit URL locale into preferences & DOM
  useEffect(() => {
    if (route.locale !== savedLocale) {
      void setLocale(route.locale);
    } else {
      void loadLocaleBundle(route.locale);
    }
  }, [route.locale, savedLocale]);

  // Register lazy tool batches
  useEffect(() => {
    void ensureAllBatchesRegistered().then(() => {
      setBatchesVersion((v) => v + 1);
    });
  }, []);

  // Navigation listener
  useEffect(() => {
    const onPopOrHash = () => {
      setRawPath(readCurrentRawPath(hashMode));
    };
    window.addEventListener(hashMode ? 'hashchange' : 'popstate', onPopOrHash);
    return () => {
      window.removeEventListener(hashMode ? 'hashchange' : 'popstate', onPopOrHash);
    };
  }, [hashMode]);

  const navigate = useCallback(
    (canonicalPath: string, overrideLocale?: LocaleCode) => {
      const targetLocale = overrideLocale ?? route.locale;
      const targetPath = buildRoutePath(canonicalPath, targetLocale);

      if (hashMode) {
        const nextHash = buildHref(canonicalPath, targetLocale, true);
        if (window.location.hash !== nextHash) {
          window.location.hash = nextHash;
        }
        setRawPath(targetPath);
      } else {
        const browserPath = withBasePath(targetPath);
        if (window.location.pathname !== browserPath || window.location.search) {
          window.history.pushState(null, '', browserPath);
        }
        setRawPath(targetPath);
      }
      window.scrollTo({ top: 0, behavior: 'auto' });
    },
    [hashMode, route.locale]
  );

  const handleChangeLocale = useCallback(
    async (nextLocale: LocaleCode) => {
      await loadLocaleBundle(nextLocale);
      setSavedLocale(nextLocale);
      navigate(rawPath, nextLocale);
    },
    [navigate, rawPath]
  );

  // Modals & Universal File Router state
  const [commandOpen, setCommandOpen] = useState(false);
  const [fileDialogOpen, setFileDialogOpen] = useState(false);
  const [routedFile, setRoutedFile] = useState<File | null>(null);
  const [routedSource, setRoutedSource] = useState<'drop' | 'pick' | 'paste'>('pick');
  const [fileNotice, setFileNotice] = useState<string | null>(null);
  const [globalDragOver, setGlobalDragOver] = useState(false);
  const [toolHeaderActions, setToolHeaderActions] = useState<ReactNode>(null);
  // Phones have no room in the top bar for a tool's own buttons, so they go above the tool.
  const isWideScreen = useMediaQuery('(min-width: 640px)');

  const hiddenFileInputRef = useRef<HTMLInputElement>(null);

  const openFileInRouter = useCallback(
    (file: File, source: 'drop' | 'pick' | 'paste') => {
      setFileNotice(null);
      setRoutedFile(file);
      setRoutedSource(source);
      setFileDialogOpen(true);
    },
    []
  );

  const triggerClipboardPaste = useCallback(async () => {
    try {
      const text = await navigator.clipboard?.readText?.();
      if (text && text.trim().length > 0) {
        const { file } = createFileFromPastedText(text);
        openFileInRouter(file, 'paste');
        return;
      }
    } catch {
      // Clipboard API requires gesture/permission in some contexts
    }
    setRoutedFile(null);
    setRoutedSource('paste');
    setFileNotice(t('dialogs.universalFile.pasteEmpty'));
    setFileDialogOpen(true);
  }, [openFileInRouter, t]);

  // Global keyboard shortcuts: Cmd/Ctrl+K, Cmd/Ctrl+O
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const isMod = e.metaKey || e.ctrlKey;
      if (!isMod) return;
      const key = e.key.toLowerCase();
      if (key === 'k') {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
      } else if (key === 'o') {
        e.preventDefault();
        setRoutedFile(null);
        setFileNotice(null);
        setFileDialogOpen(true);
      }
    };

    const onPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
      const files = e.clipboardData?.files;
      if (files && files.length > 0) {
        e.preventDefault();
        openFileInRouter(files[0], 'paste');
        return;
      }
      const text = e.clipboardData?.getData('text/plain');
      if (text && text.trim().length > 0) {
        e.preventDefault();
        const { file } = createFileFromPastedText(text);
        openFileInRouter(file, 'paste');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('paste', onPaste);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('paste', onPaste);
    };
  }, [openFileInRouter]);

  // Global drag-and-drop overlay when dragging files from OS
  useEffect(() => {
    let dragCounter = 0;

    const hasFiles = (dt: DataTransfer | null) =>
      Boolean(dt && Array.from(dt.types || []).includes('Files'));

    const onDragEnter = (e: DragEvent) => {
      if (!hasFiles(e.dataTransfer)) return;
      e.preventDefault();
      dragCounter++;
      setGlobalDragOver(true);
    };

    const onDragOver = (e: DragEvent) => {
      if (!hasFiles(e.dataTransfer)) return;
      e.preventDefault();
    };

    const onDragLeave = () => {
      if (dragCounter > 0) dragCounter--;
      if (dragCounter === 0) setGlobalDragOver(false);
    };

    const onDrop = (e: DragEvent) => {
      if (!hasFiles(e.dataTransfer)) return;
      e.preventDefault();
      dragCounter = 0;
      setGlobalDragOver(false);
      const dropped = e.dataTransfer?.files?.[0];
      if (dropped) {
        openFileInRouter(dropped, 'drop');
      }
    };

    window.addEventListener('dragenter', onDragEnter);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragenter', onDragEnter);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, [openFileInRouter]);

  // Active tool lookup & handoff consumption
  const activeTool = useMemo(() => {
    if (route.kind !== 'tool') return undefined;
    void batchesVersion;
    return getToolBySlug(route.slug);
  }, [route, batchesVersion]);

  const [handoffFile, setHandoffFile] = useState<File | null>(null);

  useEffect(() => {
    if (route.kind === 'tool') {
      const payload = consumePendingHandoff(route.slug);
      setHandoffFile(payload ? payload.file : null);
    } else {
      setHandoffFile(null);
      setToolHeaderActions(null);
    }
  }, [route]);

  // View label & document.title
  const viewLabel = useMemo(() => {
    switch (route.kind) {
      case 'home':
        return t('topBar.dashboard');
      case 'category':
        return t(`categories.${route.category}.name`).toUpperCase();
      case 'recent':
        return t('nav.recent').toUpperCase();
      case 'favorites':
        return t('nav.favorites').toUpperCase();
      case 'privacy':
        return t('nav.privacy').toUpperCase();
      case 'settings':
        return t('nav.settings').toUpperCase();
      case 'tool':
        return toolMeta(activeTool?.slug ?? route.slug).name.toUpperCase();
      case 'not-found':
        return '404';
    }
  }, [route, t, toolMeta, activeTool]);

  useEffect(() => {
    if (route.kind === 'home') {
      document.title = t('meta.homeTitle');
    } else if (route.kind === 'tool') {
      // A mode URL keeps the mode's own title, such as "PNG to JPG Converter".
      const titleName =
        activeTool && activeTool.slug !== route.slug
          ? modeMeta(route.slug).name
          : toolMeta(route.slug).name;
      document.title = `${titleName} — LeelKit`;
    } else if (route.kind === 'category') {
      document.title = `${t(`categories.${route.category}.name`)} — LeelKit`;
    } else if (route.kind !== 'not-found') {
      document.title = `${t(`nav.${route.kind}`)} — LeelKit`;
    } else {
      document.title = `404 — LeelKit`;
    }
  }, [route, t, toolMeta, modeMeta, activeTool]);

  const renderPage = () => {
    switch (route.kind) {
      case 'home':
        return (
          <HomePage
            onNavigate={navigate}
            onFilePicked={openFileInRouter}
            onTriggerPaste={() => void triggerClipboardPaste()}
          />
        );
      case 'category':
        return <CategoryPage category={route.category} onNavigate={navigate} />;
      case 'recent':
        return <RecentPage onNavigate={navigate} />;
      case 'favorites':
        return <FavoritesPage onNavigate={navigate} />;
      case 'privacy':
        return <PrivacyPage onNavigate={navigate} />;
      case 'settings':
        return (
          <SettingsPage
            onChangeLocale={(loc) => void handleChangeLocale(loc)}
          />
        );
      case 'tool':
        if (activeTool) {
          return (
            <>
              {!isWideScreen && toolHeaderActions ? (
                <div className="mb-3 flex overflow-x-auto pb-1" data-testid="tool-actions-mobile">
                  {toolHeaderActions}
                </div>
              ) : null}
              <ToolShell
                tool={activeTool}
                activeMode={route.slug}
                initialFile={handoffFile}
                onClearInitialFile={() => setHandoffFile(null)}
                onNavigate={navigate}
                onHeaderActionsChange={setToolHeaderActions}
              />
            </>
          );
        }
        return (
          <NotFoundPage
            missingPath={`/tools/${route.slug}/`}
            onNavigate={navigate}
            onOpenSearch={() => setCommandOpen(true)}
          />
        );
      case 'not-found':
        return (
          <NotFoundPage
            missingPath={route.path}
            onNavigate={navigate}
            onOpenSearch={() => setCommandOpen(true)}
          />
        );
    }
  };

  return (
    <>
      <input
        ref={hiddenFileInputRef}
        type="file"
        className="sr-only"
        aria-hidden="true"
        tabIndex={-1}
        onChange={(e) => {
          const picked = e.target.files?.[0];
          if (picked) openFileInRouter(picked, 'pick');
          e.target.value = '';
        }}
      />

      <AppLayout
        route={route}
        viewLabel={viewLabel}
        toolHeaderSlot={
          route.kind === 'tool' && activeTool ? (
            <ToolTopBarHeader tool={activeTool} onNavigate={navigate} />
          ) : undefined
        }
        toolActionsSlot={
          route.kind === 'tool' && activeTool && isWideScreen ? toolHeaderActions : undefined
        }
        hideFooter={route.kind === 'tool' && Boolean(activeTool)}
        onNavigate={navigate}
        onChangeLocale={(loc) => void handleChangeLocale(loc)}
        onOpenCommandPalette={() => setCommandOpen(true)}
        onOpenFilePicker={() => hiddenFileInputRef.current?.click()}
        onTriggerPaste={() => void triggerClipboardPaste()}
      >
        {renderPage()}
      </AppLayout>

      <CommandPaletteDialog
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
        onNavigate={navigate}
      />

      <UniversalFileDialog
        open={fileDialogOpen}
        file={routedFile}
        source={routedSource}
        notice={fileNotice}
        onClose={() => setFileDialogOpen(false)}
        onSelectFile={openFileInRouter}
        onNavigate={navigate}
      />

      {globalDragOver && (
        <div className="jk-global-drop-overlay">
          <div className="text-center space-y-2 p-6 bg-white border border-[var(--line-strong)] rounded-xl [box-shadow:var(--shadow-lg)]">
            <div className="text-2xl font-black uppercase">{t('home.dropTitle')}</div>
            <div className="text-sm font-bold">{t('home.dropSubtitle')}</div>
          </div>
        </div>
      )}
    </>
  );
}
