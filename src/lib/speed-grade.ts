export type SpeedGrade = "A" | "B" | "C" | "D" | "F";

export interface SpeedGradeInfo {
  grade: SpeedGrade;
  label: string;
  context: string;
  colorClass: string;
}

export function gradeFromMs(ms: number): SpeedGradeInfo {
  if (ms <= 0) {
    return { grade: "F", label: "Unreachable", context: "The site did not respond.", colorClass: "text-destructive" };
  }
  if (ms < 300) return { grade: "A", label: "Excellent", context: "Faster than ~90% of websites.", colorClass: "text-success" };
  if (ms < 800) return { grade: "B", label: "Good", context: "Snappy. Most visitors won't notice any wait.", colorClass: "text-success" };
  if (ms < 1500) return { grade: "C", label: "Acceptable", context: "Noticeable but tolerable. Worth improving.", colorClass: "text-warning" };
  if (ms < 3000) return { grade: "D", label: "Slow", context: "Visitors will feel the delay. Expect bounces.", colorClass: "text-warning" };
  return { grade: "F", label: "Very slow", context: "Most visitors will leave before the page loads.", colorClass: "text-destructive" };
}
