// Mock findings for the Reviews page
// This file provides sample AI review findings until the real AI service is implemented.
import type { Finding } from './FindingCard';

export const mockFindings: Finding[] = [
  {
    id: 'f1',
    title: 'Potential SQL Injection',
    description: 'User input is directly interpolated into a SQL query string.',
    severity: 'high',
    file: 'src/services/db.ts',
    line: 42,
  },
  {
    id: 'f2',
    title: 'Unused Variable',
    description: 'The variable `temp` is declared but never used.',
    severity: 'low',
    file: 'src/components/ui/Button.tsx',
    line: 12,
  },
  {
    id: 'f3',
    title: 'Possible Null Dereference',
    description: '`response.data` may be null; accessing `response.data.id` could throw.',
    severity: 'medium',
    file: 'src/lib/utils.ts',
    line: 78,
  },
];
