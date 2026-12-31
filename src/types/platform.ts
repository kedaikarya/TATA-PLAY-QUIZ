export type PlanTier = 'free' | 'guru_pro';

export interface GameCatalogOverride {
  accessType?: 'free' | 'premium';
  lynkIdUrl?: string;
  hidden?: boolean;
}

export interface PublicPlatformConfig {
  freePlayMode: boolean;
  globalLynkUrl: string;
  gameOverrides: Record<string, GameCatalogOverride>;
  updatedAt: string;
}

export interface AdminDashboardData {
  username: string;
  envOverrideActive: boolean;
  config: PublicPlatformConfig & {
    teacherEntitlements: Record<string, PlanTier>;
  };
}

export interface AdminAuthStatus {
  configured: boolean;
  envOverrideActive: boolean;
}
