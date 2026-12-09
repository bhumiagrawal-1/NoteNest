import type { CurriculumState, NoteItem } from '../types';

export type UnitCoverageStatus = 'Missing' | 'Low Coverage' | 'Well Covered';

export interface UnitCoverageItem {
  subjectId: string;
  subjectCode: string;
  subject: string;
  semester: string;
  unit: string;
  topic: string;
  approvedCount: number;
  pendingCount: number;
  status: UnitCoverageStatus;
}

export const WELL_COVERED_THRESHOLD = 2;

export function computeUnitCoverage(
  curriculum: CurriculumState,
  notes: NoteItem[]
): UnitCoverageItem[] {
  const items: UnitCoverageItem[] = [];

  curriculum.subjects.forEach((subj) => {
    Object.entries(subj.units).forEach(([sem, units]) => {
      units.forEach((u) => {
        const approvedCount = notes.filter(
          (n) =>
            n.status === 'approved' &&
            n.subject === subj.name &&
            n.semester === sem &&
            n.unit === u.num
        ).length;
        const pendingCount = notes.filter(
          (n) =>
            n.status === 'pending' &&
            n.subject === subj.name &&
            n.semester === sem &&
            n.unit === u.num
        ).length;

        let status: UnitCoverageStatus = 'Missing';
        if (approvedCount >= WELL_COVERED_THRESHOLD) {
          status = 'Well Covered';
        } else if (approvedCount >= 1) {
          status = 'Low Coverage';
        }

        items.push({
          subjectId: subj.id,
          subjectCode: subj.code,
          subject: subj.name,
          semester: sem,
          unit: u.num,
          topic: u.name,
          approvedCount,
          pendingCount,
          status,
        });
      });
    });
  });

  const priorityOrder: Record<UnitCoverageStatus, number> = {
    Missing: 0,
    'Low Coverage': 1,
    'Well Covered': 2,
  };

  return items.sort((a, b) => {
    const diff = priorityOrder[a.status] - priorityOrder[b.status];
    if (diff !== 0) return diff;
    return a.subject.localeCompare(b.subject) || a.semester.localeCompare(b.semester) || a.unit.localeCompare(b.unit);
  });
}
