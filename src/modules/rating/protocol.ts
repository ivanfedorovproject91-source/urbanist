/** Типы обмена с сервером рейтинга (Google Apps Script). */
import type { CityScore } from './score';

export type AuthPayload =
  | { type: 'telegram'; data: string }
  | { type: 'vk'; data: string }
  | { type: 'guest'; data: string };

export type Platform = 'telegram' | 'vk' | 'web';

export const SORTS = ['score', 'week', 'population', 'height', 'green', 'likes'] as const;
export type SortKey = (typeof SORTS)[number];

export interface LeaderRow {
  place: number;
  cityId: string;
  cityName: string;
  playerName: string;
  platform: Platform;
  /** Итоговый рейтинг: баллы города с учётом качества × множитель лайков. */
  score: number;
  /** Баллы города без лайков и сколько лайков у города. */
  baseScore: number;
  likes: number;
  /** Сколько раз игроки открывали город в рейтинге. */
  views: number;
  /** Качество города в процентах (0 — город ещё не пересчитан по новым правилам). */
  quality: number;
  /** Прирост баллов за текущую неделю. */
  weekGain: number;
  population: number;
  maxHeight: number;
  green: number;
  buildings: number;
  updatedAt: string;
  /** У автора активный премиум: строка выделяется жёлтым. */
  premium?: boolean;
}

export interface TopResponse {
  rows: LeaderRow[];
  total: number;
  /** Строки запрошенных городов, даже если они ниже показанных. */
  focus: LeaderRow[];
}

export type RequestStatus = 'pending' | 'approved' | 'denied' | 'revoked';

export interface AccessRequest {
  requestId: string;
  cityId: string;
  cityName: string;
  fromName: string;
  ownerName: string;
  message: string;
  status: RequestStatus;
  updatedAt: string;
}

export interface ProposalInfo {
  proposalId: string;
  cityId: string;
  cityName: string;
  fromName: string;
  note: string;
  added: number;
  changed: number;
  removed: number;
  status: 'pending' | 'accepted' | 'rejected';
  createdAt: string;
}

export interface MyCity {
  cityId: string;
  /** Идентификатор локального проекта на устройстве, с которого город опубликован. */
  projectId: string;
  cityName: string;
  score: number;
  version: number;
  updatedAt: string;
  hidden: boolean;
}

export interface MeResponse {
  /** Премиум: до какой даты и текст, который задаёт администратор. */
  premiumUntil?: string;
  premiumText?: string;
  /** Города, которым я поставил лайк. */
  liked?: string[];
  name: string;
  premium?: boolean;
  cities: MyCity[];
  /** Запросы и правки, ждущие моего решения. */
  incoming: AccessRequest[];
  /** Кому я уже разрешил редактировать. */
  granted: AccessRequest[];
  proposals: ProposalInfo[];
  /** Мои запросы к чужим городам. */
  outgoing: AccessRequest[];
  myProposals: ProposalInfo[];
}

export interface PublishResponse {
  cityId: string;
  version: number;
  score: number;
  details: CityScore;
  place: number;
  total: number;
}

export interface CityResponse {
  info: LeaderRow;
  version: number;
  snapshot: unknown;
}
