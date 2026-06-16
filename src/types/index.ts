export interface Voyage {
  id: string
  voyage_no: string
  vessel_name: string
  vessel_no?: string
  route?: string
  cargo_type?: string
  departure_port?: string
  arrival_port?: string
  arrival_date?: string
  departure_date?: string
  status: 'pending' | 'in_progress' | 'completed' | 'cancelled'
  total_cargo_weight: number
  total_actual_weight: number
  total_difference: number
  remark?: string
  created_at: string
  updated_at: string
  holds?: Hold[]
}

export interface Hold {
  id: string
  voyage_id: string
  hold_no: string
  hold_name?: string
  cargo_type?: string
  cargo_name?: string
  manifest_weight: number
  actual_weight: number
  difference: number
  status: 'pending' | 'in_progress' | 'completed'
  remark?: string
  created_at: string
  updated_at: string
  cargo_items?: CargoItem[]
  work_sessions?: WorkSession[]
  grab_records?: GrabRecord[]
  weighbridge_records?: WeighbridgeRecord[]
}

export interface CargoItem {
  id: string
  hold_id: string
  voyage_id: string
  cargo_name: string
  cargo_type?: string
  batch_no?: string
  specification?: string
  manifest_weight: number
  actual_weight: number
  unit: string
  remark?: string
  created_at: string
  updated_at: string
}

export interface WorkSession {
  id: string
  voyage_id: string
  hold_id?: string
  session_type: 'loading' | 'unloading' | 'inspection'
  start_time?: string
  end_time?: string
  duration: number
  operator?: string
  shift?: string
  weather?: string
  remark?: string
  status: 'active' | 'completed'
  created_at: string
  updated_at: string
}

export interface GrabRecord {
  id: string
  voyage_id: string
  hold_id: string
  session_id?: string
  grab_no?: string
  grab_type?: string
  start_time?: string
  end_time?: string
  grab_count: number
  cargo_weight: number
  operator?: string
  remark?: string
  created_at: string
}

export interface WeighbridgeRecord {
  id: string
  voyage_id: string
  hold_id?: string
  cargo_item_id?: string
  ticket_no?: string
  vehicle_no?: string
  driver?: string
  gross_weight: number
  tare_weight: number
  net_weight: number
  weigh_time?: string
  operator?: string
  remark?: string
  created_at: string
}

export interface ExceptionPhoto {
  id: string
  voyage_id: string
  hold_id?: string
  record_type?: string
  record_id?: string
  photo_path: string
  photo_data?: string
  description?: string
  exception_type?: string
  created_at: string
}

export interface Difference {
  id: string
  voyage_id: string
  hold_id?: string
  cargo_item_id?: string
  diff_type: 'overflow' | 'shortage'
  manifest_weight: number
  actual_weight: number
  difference: number
  diff_percent: number
  reason?: string
  reason_category?: string
  confirmed: number
  confirmed_by?: string
  confirmed_at?: string
  remark?: string
  created_at: string
  updated_at: string
}

export interface HandoverOrder {
  id: string
  voyage_id: string
  order_no: string
  issue_date?: string
  issuer?: string
  receiver?: string
  status: 'draft' | 'issued' | 'signed'
  total_manifest_weight: number
  total_actual_weight: number
  total_difference: number
  content?: string
  remark?: string
  created_at: string
  updated_at: string
}

export interface DriverSignoff {
  id: string
  handover_id: string
  driver?: string
  vehicle_no?: string
  cargo_weight: number
  sign_date?: string
  signature_path?: string
  remark?: string
  created_at: string
}

export interface OfflineQueueItem {
  id: number
  operation: string
  table_name: string
  record_id: string
  data: string
  status: 'pending' | 'synced' | 'failed'
  retry_count: number
  created_at: string
  synced_at?: string
}
