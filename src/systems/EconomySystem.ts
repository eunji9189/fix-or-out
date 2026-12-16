/** 팀 예산 지급 (PLAN 14장, M6): 다음 날 들어오는 예산은 전날 일일 등급에 따라 달라지고, D등급이면 지급이 없다. */
import { BUDGET_GRADE_MUL, TEAM_BUDGET_BASE, type Grade, type Rank } from '../config/balance';

export interface BudgetPayout { base: number; mul: number; amount: number }

export function budgetPayout(rank: Rank, grade: Grade): BudgetPayout {
  const base = TEAM_BUDGET_BASE[rank];
  const mul = BUDGET_GRADE_MUL[grade];
  return { base, mul, amount: Math.round(base * mul) };
}
