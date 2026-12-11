import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { LocaleCode, ParsedRoute } from './types/tool';
import { loadLocaleBundle, setLocale, useT } from './i18n';
import {
  consumePendingHandoff,
  createFileFromPastedText
} from './state/file-handoff';
import {
  isSupportDismissed,
  setSavedLocale,
  usePreferences
} from './state/preferences';
import {
  ensureAllBatchesRegistered,
  getToolBySlug
} from './tools/registry';
import { isExtensionRuntime } from './utils/assets';
import { buildHref, buildRoutePath, parseRoutePath } from './utils/router';
import { AppLayout } from './components/layout/AppLayout';
import { CommandPaletteDialog } from './components/modals/CommandPaletteDialog';
import { SupportDialog } from './components/modals/SupportDialog';
import { UniversalFileDialog } from './components/modals/UniversalFileDialog';
import { CareerSponsorsPage } from './components/pages/CareerSponsorsPage';
import { CategoryPage } from './components/pages/CategoryPage';
import { ContactPage } from './components/pages/ContactPage';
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
  return window.location.pathname || '/';
}

function hasSupportQueryParam(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  if (params.get('support') === '1') return true;
  const hashQueryIdx = window.location.hash.indexOf('?');
  if (hashQueryIdx !== -1) {
    const hashParams = new URLSearchParams(window.location.hash.slice(hashQueryIdx));
    return hashParams.get('support') === '1';
  }
  return false;
}

export default function App() {
  const hashMode = useHashMode();
  const { locale: savedLocale } = usePreferences();
  const { t, toolMeta } = useT();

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
        if (window.location.pathname !== targetPath || window.location.search) {
          window.history.pushState(null, '', targetPath);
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
  const [supportOpen, setSupportOpen] = useState<boolean>(() => {
    return hasSupportQueryParam() && !isSupportDismissed();
  });
  const [globalDragOver, setGlobalDragOver] = useState(false);
  const [toolHeaderActions, setToolHeaderActions] = useState<ReactNode>(null);

  const hiddenFileInputRef = useRef<HTMLInputElement>(null);

  // 60-second SupportDialog timer
  useEffect(() => {
    if (isSupportDismissed()) return;
    if (hasSupportQueryParam()) {
      setSupportOpen(true);
      return;
    }
    const timer = window.setTimeout(() => {
      if (!isSupportDismissed()) {
        setSupportOpen(true);
      }
    }, 60_000);
    return () => window.clearTimeout(timer);
  }, []);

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
      case 'career':
        return t('nav.career').toUpperCase();
      case 'contact':
        return t('nav.contact').toUpperCase();
      case 'privacy':
        return t('nav.privacy').toUpperCase();
      case 'settings':
        return t('nav.settings').toUpperCase();
      case 'tool':
        return toolMeta(route.slug).name.toUpperCase();
      case 'not-found':
        return '404';
    }
  }, [route, t, toolMeta]);

  useEffect(() => {
    if (route.kind === 'home') {
      document.title = t('meta.homeTitle');
    } else if (route.kind === 'tool') {
      document.title = `${toolMeta(route.slug).name} — ToolBox`;
    } else if (route.kind === 'category') {
      document.title = `${t(`categories.${route.category}.name`)} — ToolBox`;
    } else if (route.kind !== 'not-found') {
      document.title = `${t(`nav.${route.kind}`)} — ToolBox`;
    } else {
      document.title = `404 — ToolBox`;
    }
  }, [route, t, toolMeta]);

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
      case 'career':
        return <CareerSponsorsPage />;
      case 'contact':
        return <ContactPage />;
      case 'privacy':
        return <PrivacyPage onNavigate={navigate} />;
      case 'settings':
        return (
          <SettingsPage
            onChangeLocale={(loc) => void handleChangeLocale(loc)}
            onOpenSupportDialog={() => setSupportOpen(true)}
          />
        );
      case 'tool':
        if (activeTool) {
          return (
            <ToolShell
              tool={activeTool}
              initialFile={handoffFile}
              onClearInitialFile={() => setHandoffFile(null)}
              onNavigate={navigate}
              onHeaderActionsChange={setToolHeaderActions}
            />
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
          route.kind === 'tool' && activeTool ? toolHeaderActions : undefined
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

      <SupportDialog
        open={supportOpen}
        onClose={() => setSupportOpen(false)}
      />

      {globalDragOver && (
        <div className="jk-global-drop-overlay">
          <div className="text-center space-y-2 p-6 bg-white border-2 border-[#111111] rounded-xl shadow-[6px_6px_0_#111111]">
            <div className="text-2xl font-black uppercase">{t('home.dropTitle')}</div>
            <div className="text-sm font-bold">{t('home.dropSubtitle')}</div>
          </div>
        </div>
      )}
    </>
  );
}
