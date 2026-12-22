import { supabase } from './supabaseClient';
import { DesktopWebTelemetryState } from './desktopWebTelemetryService';

type RemoteDesktopPairingRow = {
  desktop_profile_id: string;
  mobile_profile_id: string;
  status: 'active' | 'inactive';
  paired_at: string;
  updated_at: string;
};

type RemoteDesktopTelemetryRow = {
  desktop_profile_id: string;
  snapshot_date: string;
  web_browsing_seconds: number;
  weighted_video_seconds: number;
  page_load_count: number;
  data_transfer_bytes: number;
  website_category_time: Record<string, number> | null;
  synced_at: string;
};

export interface DesktopTelemetrySnapshot {
  desktopProfileId: string;
  snapshotDate: string;
  webBrowsingSeconds: number;
  weightedVideoSeconds: number;
  pageLoadCount: number;
  dataTransferBytes: number;
  websiteCategoryTime: Record<string, number>;
  syncedAt: string;
}

export interface DesktopPairingStatus {
  desktopProfileId: string;
  mobileProfileId: string;
  status: 'active' | 'inactive';
  pairedAt: string;
  updatedAt: string;
}

const toSnapshotDate = () => new Date().toISOString().slice(0, 10);

const mapTelemetryRow = (row: RemoteDesktopTelemetryRow): DesktopTelemetrySnapshot => ({
  desktopProfileId: row.desktop_profile_id,
  snapshotDate: row.snapshot_date,
  webBrowsingSeconds: row.web_browsing_seconds,
  weightedVideoSeconds: row.weighted_video_seconds,
  pageLoadCount: row.page_load_count,
  dataTransferBytes: row.data_transfer_bytes,
  websiteCategoryTime: row.website_category_time ?? {},
  syncedAt: row.synced_at,
});

const mapPairingRow = (row: RemoteDesktopPairingRow): DesktopPairingStatus => ({
  desktopProfileId: row.desktop_profile_id,
  mobileProfileId: row.mobile_profile_id,
  status: row.status,
  pairedAt: row.paired_at,
  updatedAt: row.updated_at,
});

export const upsertDesktopPairing = async ({
  desktopProfileId,
  mobileProfileId,
}: {
  desktopProfileId: string;
  mobileProfileId: string;
}) => {
  const { error } = await supabase.from('desktop_pairings').upsert(
    {
      desktop_profile_id: desktopProfileId,
      mobile_profile_id: mobileProfileId,
      status: 'active',
    },
    { onConflict: 'desktop_profile_id,mobile_profile_id' },
  );

  if (error) {
    throw error;
  }
};

export const clearDesktopPairing = async ({
  desktopProfileId,
  mobileProfileId,
}: {
  desktopProfileId: string;
  mobileProfileId: string;
}) => {
  const { error } = await supabase
    .from('desktop_pairings')
    .update({
      status: 'inactive',
      updated_at: new Date().toISOString(),
    })
    .eq('desktop_profile_id', desktopProfileId)
    .eq('mobile_profile_id', mobileProfileId);

  if (error) {
    throw error;
  }
};

export const fetchDesktopPairingForDesktop = async (
  desktopProfileId: string,
): Promise<DesktopPairingStatus | null> => {
  const { data, error } = await supabase
    .from('desktop_pairings')
    .select('desktop_profile_id, mobile_profile_id, status, paired_at, updated_at')
    .eq('desktop_profile_id', desktopProfileId)
    .eq('status', 'active')
    .order('updated_at', { ascending: false })
    .limit(1)
    .maybeSingle<RemoteDesktopPairingRow>();

  if (error) {
    throw error;
  }

  return data ? mapPairingRow(data) : null;
};

export const pushDesktopTelemetrySnapshot = async ({
  desktopProfileId,
  telemetry,
}: {
  desktopProfileId: string;
  telemetry: DesktopWebTelemetryState;
}) => {
  const { error } = await supabase.from('desktop_telemetry_daily').upsert(
    {
      desktop_profile_id: desktopProfileId,
      snapshot_date: toSnapshotDate(),
      web_browsing_seconds: telemetry.webBrowsingSeconds,
      weighted_video_seconds: telemetry.weightedVideoSeconds,
      page_load_count: telemetry.pageLoadCount,
      data_transfer_bytes: telemetry.dataTransferBytes,
      website_category_time: telemetry.websiteCategoryTime,
    },
    { onConflict: 'desktop_profile_id,snapshot_date' },
  );

  if (error) {
    throw error;
  }
};

export const fetchDesktopTelemetryForDesktop = async (
  desktopProfileId: string,
): Promise<DesktopTelemetrySnapshot | null> => {
  const { data, error } = await supabase
    .from('desktop_telemetry_daily')
    .select(
      'desktop_profile_id, snapshot_date, web_browsing_seconds, weighted_video_seconds, page_load_count, data_transfer_bytes, website_category_time, synced_at',
    )
    .eq('desktop_profile_id', desktopProfileId)
    .eq('snapshot_date', toSnapshotDate())
    .maybeSingle<RemoteDesktopTelemetryRow>();

  if (error) {
    throw error;
  }

  return data ? mapTelemetryRow(data) : null;
};

export const fetchPairedDesktopTelemetryForMobile = async (
  mobileProfileId: string,
): Promise<DesktopTelemetrySnapshot | null> => {
  const { data: pairing, error: pairingError } = await supabase
    .from('desktop_pairings')
    .select('desktop_profile_id, mobile_profile_id, status, paired_at, updated_at')
    .eq('mobile_profile_id', mobileProfileId)
    .eq('status', 'active')
    .order('updated_at', { ascending: false })
    .limit(1)
    .maybeSingle<RemoteDesktopPairingRow>();

  if (pairingError) {
    throw pairingError;
  }

  if (!pairing) {
    return null;
  }

  return fetchDesktopTelemetryForDesktop(pairing.desktop_profile_id);
};
