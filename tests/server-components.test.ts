/** The package can be imported where React Server Components run: React has no `createContext`, `Component` or `useState` there. */
import { expect, it, vi } from 'vitest';

it('is imported without what React has only for client components', async () => {
  vi.resetModules();
  vi.doMock('react', async (original) => {
    const { createContext, Component, useState, useLayoutEffect, ...rest } = (await original<{ default: Record<string, unknown> }>()).default;
    return { ...rest, createContext: undefined, Component: undefined, useState: undefined, useLayoutEffect: undefined, default: rest };
  });
  expect((await import('../src/index.js')).Sheet).toBeTypeOf('function');
  vi.doUnmock('react');
});
