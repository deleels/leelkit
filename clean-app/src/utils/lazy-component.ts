import { createElement, use, type ComponentType } from 'react';

type Loader<P> = () => Promise<ComponentType<P>>;

const preloaders = new Set<() => Promise<unknown>>();

export function lazyComponent<P extends object>(loader: Loader<P>): ComponentType<P> & {
  preload: () => Promise<ComponentType<P>>;
} {
  // React's use() returns at once, without suspending, for a promise marked as fulfilled.
  type TrackedPromise = Promise<ComponentType<P>> & {
    status?: 'fulfilled';
    value?: ComponentType<P>;
  };
  let pending: TrackedPromise | null = null;
  const preload = () => {
    if (!pending) {
      const promise: TrackedPromise = loader();
      promise.then((component) => {
        promise.status = 'fulfilled';
        promise.value = component;
      });
      pending = promise;
    }
    return pending;
  };
  preloaders.add(preload);

  function LazyComponent(props: P) {
    // use() runs on every render, so the hook order stays the same before and after loading.
    const Component = use(preload() as Promise<ComponentType<P>>);
    return createElement(Component, props);
  }
  LazyComponent.preload = preload;
  return LazyComponent;
}

export function preloadAllLazyComponents(): Promise<unknown[]> {
  return Promise.all(Array.from(preloaders, (preload) => preload()));
}
