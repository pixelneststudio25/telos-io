import type { Plugin } from 'vite'
export function precachePlugin(): Plugin
export function stampServiceWorker(dist: string): { version: string; files: string[] }
export function listPrecache(dist: string): string[]
