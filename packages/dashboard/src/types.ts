export interface TestAccount {
  email: string;
  password: string | null;
  note?: string;
}

export interface Challenge {
  id: string;
  category: string;
  difficulty: "EASY" | "MEDIUM" | "HARD" | "EXPERT";
  app: string;
  appName: string;
  title: string;
  scenario: string;
  startPath: string;
  launchUrl: string;
  testAccounts: TestAccount[];
  objectives: string[];
  successCondition: string;
  statusEndpoint: string;
  resetEndpoint: string;
}

export interface AppInfo {
  id: string;
  name: string;
  description: string;
  devUrl: string;
  dockerUrl: string;
}

export interface CategoryInfo {
  id: string;
  label: string;
  letter: string;
}

export interface Catalog {
  apps: AppInfo[];
  categories: CategoryInfo[];
  challenges: Challenge[];
}

export interface ChallengeStatus {
  completed: boolean;
  completedAt: string | null;
  lastResetAt: string | null;
  reachable: boolean;
  error?: string;
}

export type StatusMap = Record<string, ChallengeStatus>;
