export function isTestModule(n: { id: string; path: string }): boolean {
  return n.id === 'tests' || n.id.startsWith('tests.') || n.path.startsWith('tests/') || n.path.startsWith('test/');
}
