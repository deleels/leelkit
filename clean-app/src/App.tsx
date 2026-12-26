import { useCallback, useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import type { ParsedRoute } from './types/tool';
import {
  consumePendingHandoff,
  createFileFromPastedText
} from './state/file-handoff';
import { filesIn, hasFolder } from './state/dropped-files';
import { givePageFiles } from './state/page-files';
import { categoryOf } from './tools/groups';
import { fileMatchesTool, getModeDefinition, getToolBySlug, modeName } from './tools/registry';
import { HOME_TITLE, PAGE_TITLES } from './utils/page-texts';
import { currentAddress } from './utils/old-addresses';
import { parseRoutePath, stripBasePath, withBasePath } from './utils/router';
import { AppLayout } from './components/layout/AppLayout';
import { CommandPaletteDialog } from './components/modals/CommandPaletteDialog';
import { UniversalFileDialog } from './components/modals/UniversalFileDialog';
import { CategoryPage } from './components/pages/CategoryPage';
import { HomePage } from './components/pages/HomePage';
import { NotFoundPage } from './components/pages/NotFoundPage';
import { PrivacyPage } from './components/pages/PrivacyPage';
import { ToolShell } from './components/shell/ToolShell';

const NO_FOLDERS = 'Folders cannot be added, only files.';

function readCurrentRawPath(): string {
  if (typeof window === 'undefined') return '/';
  const asked = stripBasePath(window.location.pathname || '/');
  const path = currentAddress(asked);
  if (path !== asked) {
    window.history.replaceState(window.history.state, '', withBasePath(path) + window.location.search + window.location.hash);
  }
  return path;
}

export default function App() {

  const [rawPath, setRawPath] = useState<string>(readCurrentRawPath);
  const [folderRefused, setFolderRefused] = useState(false);

  const route: ParsedRoute = useMemo(() => parseRoutePath(rawPath), [rawPath]);

  useEffect(() => {
    const onPop = () => {
      setRawPath(readCurrentRawPath());
    };
    window.addEventListener('popstate', onPop);
    return () => {
      window.removeEventListener('popstate', onPop);
    };
  }, []);

  const navigate = useCallback(
    (canonicalPath: string) => {
      const browserPath = withBasePath(canonicalPath);
      if (window.location.pathname !== browserPath || window.location.search) {
        window.history.pushState(null, '', browserPath);
      }
      setRawPath(canonicalPath);
      setFolderRefused(false);
      window.scrollTo({ top: 0, behavior: 'auto' });
    },
    []
  );

  const [commandOpen, setCommandOpen] = useState(false);
  const [fileDialogOpen, setFileDialogOpen] = useState(false);
  const [routedFile, setRoutedFile] = useState<File | null>(null);
  const [routedSource, setRoutedSource] = useState<'drop' | 'pick' | 'paste'>('pick');
  const [globalDragOver, setGlobalDragOver] = useState(false);

  const openFileInRouter = useCallback(
    (file: File, source: 'drop' | 'pick' | 'paste') => {
      setRoutedFile(file);
      setRoutedSource(source);
      setFileDialogOpen(true);
    },
    []
  );

  const toolSlug = route.kind === 'tool' ? route.slug : '';
  const takeFiles = useCallback(
    (files: File[], source: 'drop' | 'paste') => {
      const tool = getModeDefinition(toolSlug);
      if (tool && files.some((file) => fileMatchesTool(file, tool)) && givePageFiles(files)) return;
      openFileInRouter(files[0], source);
    },
    [toolSlug, openFileInRouter]
  );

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
        setFolderRefused(false);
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
      const files = filesIn(e.clipboardData);
      const folder = hasFolder(e.clipboardData);
      setFolderRefused(folder);
      if (files.length > 0 || folder) {
        e.preventDefault();
        if (files.length > 0) takeFiles(files, 'paste');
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
  }, [openFileInRouter, takeFiles]);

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
      // A drop area on the page already took the file.
      const taken = e.defaultPrevented;
      e.preventDefault();
      dragCounter = 0;
      setGlobalDragOver(false);
      setFolderRefused(hasFolder(e.dataTransfer));
      if (taken) return;
      const dropped = filesIn(e.dataTransfer);
      if (dropped.length > 0) takeFiles(dropped, 'drop');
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
  }, [takeFiles]);

  const activeTool = route.kind === 'tool' ? getToolBySlug(route.slug) : undefined;

  const [handoffFile, setHandoffFile] = useState<File | null>(null);

  useEffect(() => {
    if (route.kind === 'tool') {
      const payload = consumePendingHandoff(route.slug);
      setHandoffFile(payload ? payload.file : null);
    } else {
      setHandoffFile(null);
    }
  }, [route]);

  useEffect(() => {
    if (route.kind === 'home') {
      document.title = HOME_TITLE;
    } else if (route.kind === 'tool') {
      const titleName = activeTool?.slug === route.slug ? activeTool.name : modeName(route.slug);
      document.title = `${titleName} | LeelKit`;
    } else if (route.kind === 'category') {
      document.title = `${categoryOf(route.category).name} | LeelKit`;
    } else if (route.kind !== 'not-found') {
      document.title = `${PAGE_TITLES[route.kind]} | LeelKit`;
    } else {
      document.title = `404 | LeelKit`;
    }
  }, [route, activeTool]);

  const renderPage = () => {
    switch (route.kind) {
      case 'home':
        return (
          <HomePage
            onNavigate={navigate}
            onFilePicked={openFileInRouter}
          />
        );
      case 'category':
        return <CategoryPage category={route.category} onNavigate={navigate} />;
      case 'privacy':
        return <PrivacyPage />;
      case 'tool':
        if (activeTool) {
          return (
            <ToolShell
              tool={activeTool}
              activeMode={route.slug}
              initialFile={handoffFile}
              onClearInitialFile={() => setHandoffFile(null)}
              onNavigate={navigate}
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
      <AppLayout
        route={route}
        onNavigate={navigate}
        onOpenSearch={() => setCommandOpen(true)}
        onOpenFile={() => {
          setRoutedFile(null);
          setFolderRefused(false);
          setFileDialogOpen(true);
        }}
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
        notice={folderRefused && fileDialogOpen ? NO_FOLDERS : null}
        onClose={() => {
          setFileDialogOpen(false);
          setFolderRefused(false);
        }}
        onSelectFile={openFileInRouter}
        onNavigate={navigate}
      />

      <div role="alert" className="fixed inset-x-4 bottom-4 z-50 flex justify-center pointer-events-none">
        {folderRefused && !fileDialogOpen && (
          <p className="jk-surface pointer-events-auto flex items-center gap-3 px-4 py-3 text-sm font-semibold">
            {NO_FOLDERS}
            <button type="button" aria-label="Close this message" onClick={() => setFolderRefused(false)} className="cursor-pointer">
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </p>
        )}
      </div>

      {globalDragOver && (
        <div className="jk-global-drop-overlay">
          <div className="text-center space-y-1">
            <div className="jk-display">Drop a file anywhere</div>
          </div>
        </div>
      )}
    </>
  );
}
