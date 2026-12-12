import { createElement, use, type ComponentType } from 'react';

type Loader<P> = () => Promise<ComponentType<P>>;

const preloaders = new Set<() => Promise<unknown>>();

/**
 * Loads a component the first time it renders, like React.lazy, with two differences:
 * once its code has loaded it renders at once, with no Suspense fallback, and it can be
 * preloaded. Dispatchers use it so a tool loads only the code of the mode it shows.
 */
export function lazyComponent<P extends object>(loader: Loader<P>): ComponentType<P> & {
  preload: () => Promise<ComponentType<P>>;
} {
  let loaded: ComponentType<P> | null = null;
  let pending: Promise<ComponentType<P>> | null = null;
  const preload = () => {
    pending ??= loader().then((component) => {
      loaded = component;
      return component;
    });
    return pending;
  };
  preloaders.add(preload);

  function LazyComponent(props: P) {
    const Component = loaded ?? use(preload());
    return createElement(Component, props);
  }
  LazyComponent.preload = preload;
  return LazyComponent;
}

/** Loads every component made with lazyComponent so far. Tests call it before rendering. */
export function preloadAllLazyComponents(): Promise<unknown[]> {
  return Promise.all(Array.from(preloaders, (preload) => preload()));
}
