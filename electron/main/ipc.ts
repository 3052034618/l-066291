import { ipcMain } from 'electron'
import { run, get, all } from './database'
import { v4 as uuidv4 } from 'uuid'
import * as XLSX from 'xlsx'
import fs from 'fs'
import path from 'path'
import ExcelJS from 'exceljs'
import dayjs from 'dayjs'

function addOfflineOperation(operation: string, tableName: string, recordId: string, data: any) {
  run(
    `INSERT INTO offline_queue (operation, table_name, record_id, data, status) VALUES (?, ?, ?, ?, 'pending')`,
    [operation, tableName, recordId, JSON.stringify(data)]
  )
}

ipcMain.handle('voyage:list', async (_, params: { page?: number; pageSize?: number; keyword?: string; status?: string; start_date?: string; end_date?: string; date_field?: string }) => {
  const page = params.page || 1
  const pageSize = params.pageSize || 20
  const offset = (page - 1) * pageSize

  let where = 'WHERE 1=1'
  const args: any[] = []

  if (params.keyword) {
    where += ' AND (voyage_no LIKE ? OR vessel_name LIKE ? OR cargo_type LIKE ?)'
    args.push(`%${params.keyword}%`, `%${params.keyword}%`, `%${params.keyword}%`)
  }
  if (params.status) {
    where += ' AND status = ?'
    args.push(params.status)
  }
  if (params.start_date && params.end_date) {
    const field = params.date_field || 'arrival_date'
    where += ` AND date(${field}) >= date(?) AND date(${field}) <= date(?)`
    args.push(params.start_date, params.end_date)
  } else if (params.start_date) {
    const field = params.date_field || 'arrival_date'
    where += ` AND date(${field}) >= date(?)`
    args.push(params.start_date)
  } else if (params.end_date) {
    const field = params.date_field || 'arrival_date'
    where += ` AND date(${field}) <= date(?)`
    args.push(params.end_date)
  }

  const countResult = get(`SELECT COUNT(*) as total FROM voyages ${where}`, args)
  const total = countResult?.total || 0
  const list = all(
    `SELECT * FROM voyages ${where} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
    [...args, pageSize, offset]
  )

  return { total, list }
})

ipcMain.handle('voyage:get', async (_, id: string) => {
  const voyage = get('SELECT * FROM voyages WHERE id = ?', [id])
  if (voyage) {
    voyage.holds = all('SELECT * FROM holds WHERE voyage_id = ? ORDER BY hold_no', [id])
    for (const hold of voyage.holds) {
      hold.cargo_items = all('SELECT * FROM cargo_items WHERE hold_id = ?', [hold.id])
    }
  }
  return voyage
})

ipcMain.handle('voyage:create', async (_, data: any) => {
  const id = uuidv4()
  run(
    `INSERT INTO voyages (id, voyage_no, vessel_name, vessel_no, route, cargo_type, 
      departure_port, arrival_port, arrival_date, departure_date, remark)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id, data.voyage_no, data.vessel_name, data.vessel_no, data.route, data.cargo_type,
      data.departure_port, data.arrival_port, data.arrival_date, data.departure_date, data.remark
    ]
  )
  addOfflineOperation('create', 'voyages', id, data)
  return id
})

ipcMain.handle('voyage:update', async (_, id: string, data: any) => {
  run(
    `UPDATE voyages SET 
      voyage_no = ?, vessel_name = ?, vessel_no = ?, route = ?, cargo_type = ?,
      departure_port = ?, arrival_port = ?, arrival_date = ?, departure_date = ?, 
      status = ?, remark = ?, updated_at = datetime('now', 'localtime')
    WHERE id = ?`,
    [
      data.voyage_no, data.vessel_name, data.vessel_no, data.route, data.cargo_type,
      data.departure_port, data.arrival_port, data.arrival_date, data.departure_date,
      data.status || 'pending', data.remark, id
    ]
  )
  addOfflineOperation('update', 'voyages', id, data)
  return true
})

ipcMain.handle('voyage:delete', async (_, id: string) => {
  run('DELETE FROM voyages WHERE id = ?', [id])
  addOfflineOperation('delete', 'voyages', id, null)
  return true
})

ipcMain.handle('voyage:importManifest', async (_, filePath: string) => {
  const workbook = XLSX.readFile(filePath)
  const sheetName = workbook.SheetNames[0]
  const worksheet = workbook.Sheets[sheetName]
  const jsonData: any[] = XLSX.utils.sheet_to_json(worksheet)

  const voyageId = uuidv4()
  let voyageInfo: any = {}
  const holdMap = new Map<string, string>()

  if (jsonData.length > 0) {
    const firstRow = jsonData[0]
    voyageInfo = {
      voyage_no: firstRow['航次号'] || firstRow['voyage_no'] || firstRow['Voyage'] || 'IMPORT-' + Date.now(),
      vessel_name: firstRow['船名'] || firstRow['vessel_name'] || firstRow['Vessel'] || '未知船舶',
      vessel_no: firstRow['船号'] || firstRow['vessel_no'] || '',
      route: firstRow['航线'] || firstRow['route'] || '',
      cargo_type: firstRow['货种'] || firstRow['cargo_type'] || '',
      departure_port: firstRow['起运港'] || firstRow['departure_port'] || '',
      arrival_port: firstRow['到达港'] || firstRow['arrival_port'] || '',
      arrival_date: firstRow['到港日期'] || firstRow['arrival_date'] || '',
    }
  }

  run(
    `INSERT INTO voyages (id, voyage_no, vessel_name, vessel_no, route, cargo_type, 
      departure_port, arrival_port, arrival_date, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
    [
      voyageId, voyageInfo.voyage_no, voyageInfo.vessel_name, voyageInfo.vessel_no,
      voyageInfo.route, voyageInfo.cargo_type, voyageInfo.departure_port,
      voyageInfo.arrival_port, voyageInfo.arrival_date
    ]
  )

  let totalWeight = 0

  for (const row of jsonData) {
    const holdNo = String(row['舱号'] || row['hold_no'] || row['Hold'] || '1')
    const holdName = String(row['舱名'] || row['hold_name'] || '')
    const cargoName = String(row['货名'] || row['cargo_name'] || row['Cargo'] || '')
    const cargoType = String(row['货种'] || row['cargo_type'] || '')
    const batchNo = String(row['批号'] || row['batch_no'] || '')
    const specification = String(row['规格'] || row['specification'] || '')
    const manifestWeight = parseFloat(row['舱单吨数'] || row['manifest_weight'] || row['Weight'] || 0)
    const unit = String(row['单位'] || row['unit'] || '吨')

    totalWeight += manifestWeight

    let holdId = holdMap.get(holdNo)
    if (!holdId) {
      holdId = uuidv4()
      holdMap.set(holdNo, holdId)
      run(
        `INSERT INTO holds (id, voyage_id, hold_no, hold_name, cargo_type, manifest_weight, status)
        VALUES (?, ?, ?, ?, ?, ?, 'pending')`,
        [holdId, voyageId, holdNo, holdName, cargoType, 0]
      )
    }

    const cargoItemId = uuidv4()
    run(
      `INSERT INTO cargo_items (id, hold_id, voyage_id, cargo_name, cargo_type, batch_no, 
        specification, manifest_weight, unit)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [cargoItemId, holdId, voyageId, cargoName, cargoType, batchNo, specification, manifestWeight, unit]
    )
  }

  for (const [, holdId] of holdMap) {
    const result = get('SELECT SUM(manifest_weight) as total FROM cargo_items WHERE hold_id = ?', [holdId])
    const holdTotal = result?.total || 0
    run('UPDATE holds SET manifest_weight = ? WHERE id = ?', [holdTotal, holdId])
  }

  run('UPDATE voyages SET total_cargo_weight = ? WHERE id = ?', [totalWeight, voyageId])

  return voyageId
})

ipcMain.handle('hold:list', async (_, voyageId: string) => {
  return all('SELECT * FROM holds WHERE voyage_id = ? ORDER BY hold_no', [voyageId])
})

ipcMain.handle('hold:get', async (_, id: string) => {
  const hold = get('SELECT * FROM holds WHERE id = ?', [id])
  if (hold) {
    hold.cargo_items = all('SELECT * FROM cargo_items WHERE hold_id = ?', [id])
    hold.work_sessions = all('SELECT * FROM work_sessions WHERE hold_id = ? ORDER BY start_time DESC', [id])
    hold.grab_records = all('SELECT * FROM grab_records WHERE hold_id = ? ORDER BY created_at DESC', [id])
    hold.weighbridge_records = all('SELECT * FROM weighbridge_records WHERE hold_id = ? ORDER BY created_at DESC', [id])
  }
  return hold
})

ipcMain.handle('hold:update', async (_, id: string, data: any) => {
  run(
    `UPDATE holds SET 
      hold_name = ?, cargo_type = ?, actual_weight = ?, status = ?, remark = ?,
      updated_at = datetime('now', 'localtime')
    WHERE id = ?`,
    [data.hold_name, data.cargo_type, data.actual_weight || 0, data.status || 'pending', data.remark, id]
  )
  return true
})

ipcMain.handle('cargoItem:list', async (_, holdId: string) => {
  return all('SELECT * FROM cargo_items WHERE hold_id = ?', [holdId])
})

ipcMain.handle('cargoItem:update', async (_, id: string, data: any) => {
  run(
    `UPDATE cargo_items SET 
      cargo_name = ?, cargo_type = ?, batch_no = ?, specification = ?, 
      actual_weight = ?, unit = ?, remark = ?,
      updated_at = datetime('now', 'localtime')
    WHERE id = ?`,
    [
      data.cargo_name, data.cargo_type, data.batch_no, data.specification,
      data.actual_weight || 0, data.unit, data.remark, id
    ]
  )
  return true
})

ipcMain.handle('workSession:list', async (_, voyageId: string, holdId?: string) => {
  let sql = 'SELECT * FROM work_sessions WHERE voyage_id = ?'
  const args: any[] = [voyageId]
  if (holdId) {
    sql += ' AND hold_id = ?'
    args.push(holdId)
  }
  sql += ' ORDER BY created_at DESC'
  return all(sql, args)
})

ipcMain.handle('workSession:create', async (_, data: any) => {
  const id = uuidv4()
  run(
    `INSERT INTO work_sessions (id, voyage_id, hold_id, session_type, start_time, 
      operator, shift, weather, remark, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')`,
    [
      id, data.voyage_id, data.hold_id, data.session_type, data.start_time,
      data.operator, data.shift, data.weather, data.remark
    ]
  )
  addOfflineOperation('create', 'work_sessions', id, data)
  return id
})

ipcMain.handle('workSession:end', async (_, id: string, endTime: string) => {
  const session = get('SELECT * FROM work_sessions WHERE id = ?', [id])
  if (session) {
    const start = new Date(session.start_time).getTime()
    const end = new Date(endTime).getTime()
    const duration = Math.max(0, (end - start) / 1000 / 60)
    run(
      `UPDATE work_sessions SET end_time = ?, duration = ?, status = 'completed',
        updated_at = datetime('now', 'localtime')
      WHERE id = ?`,
      [endTime, duration, id]
    )
    addOfflineOperation('update', 'work_sessions', id, { end_time: endTime, duration, status: 'completed' })
  }
  return true
})

ipcMain.handle('grabRecord:list', async (_, voyageId: string, holdId?: string) => {
  let sql = 'SELECT * FROM grab_records WHERE voyage_id = ?'
  const args: any[] = [voyageId]
  if (holdId) {
    sql += ' AND hold_id = ?'
    args.push(holdId)
  }
  sql += ' ORDER BY created_at DESC'
  return all(sql, args)
})

ipcMain.handle('grabRecord:create', async (_, data: any) => {
  const id = uuidv4()
  run(
    `INSERT INTO grab_records (id, voyage_id, hold_id, session_id, grab_no, grab_type,
      start_time, end_time, grab_count, cargo_weight, operator, remark)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id, data.voyage_id, data.hold_id, data.session_id, data.grab_no, data.grab_type,
      data.start_time, data.end_time, data.grab_count || 0, data.cargo_weight || 0,
      data.operator, data.remark
    ]
  )
  addOfflineOperation('create', 'grab_records', id, data)
  return id
})

ipcMain.handle('weighbridge:list', async (_, voyageId: string, holdId?: string) => {
  let sql = 'SELECT * FROM weighbridge_records WHERE voyage_id = ?'
  const args: any[] = [voyageId]
  if (holdId) {
    sql += ' AND hold_id = ?'
    args.push(holdId)
  }
  sql += ' ORDER BY created_at DESC'
  return all(sql, args)
})

ipcMain.handle('weighbridge:create', async (_, data: any) => {
  const id = uuidv4()
  const netWeight = (data.gross_weight || 0) - (data.tare_weight || 0)
  run(
    `INSERT INTO weighbridge_records (id, voyage_id, hold_id, cargo_item_id, ticket_no,
      vehicle_no, driver, gross_weight, tare_weight, net_weight, weigh_time, operator, remark)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id, data.voyage_id, data.hold_id, data.cargo_item_id, data.ticket_no,
      data.vehicle_no, data.driver, data.gross_weight || 0, data.tare_weight || 0,
      netWeight, data.weigh_time, data.operator, data.remark
    ]
  )
  if (data.hold_id) {
    const holdResult = get(
      'SELECT COALESCE(SUM(net_weight), 0) as total FROM weighbridge_records WHERE hold_id = ?',
      [data.hold_id]
    )
    const holdTotal = holdResult?.total || 0
    run('UPDATE holds SET actual_weight = ? WHERE id = ?', [holdTotal, data.hold_id])
    const holdInfo = get('SELECT voyage_id, manifest_weight FROM holds WHERE id = ?', [data.hold_id])
    if (holdInfo) {
      const holdDiff = holdTotal - (holdInfo.manifest_weight || 0)
      run('UPDATE holds SET difference = ? WHERE id = ?', [holdDiff, data.hold_id])
      const voyageResult = get(
        'SELECT COALESCE(SUM(net_weight), 0) as total FROM weighbridge_records WHERE voyage_id = ?',
        [data.voyage_id]
      )
      const voyageTotal = voyageResult?.total || 0
      const voyageInfo = get('SELECT total_cargo_weight FROM voyages WHERE id = ?', [data.voyage_id])
      const voyageDiff = voyageTotal - (voyageInfo?.total_cargo_weight || 0)
      run(
        'UPDATE voyages SET total_actual_weight = ?, total_difference = ? WHERE id = ?',
        [voyageTotal, voyageDiff, data.voyage_id]
      )
    }
  }
  addOfflineOperation('create', 'weighbridge_records', id, data)
  return id
})

ipcMain.handle('photo:add', async (_, data: any) => {
  const id = uuidv4()
  const photoData = data.photo_data ? Buffer.from(data.photo_data, 'base64') : null
  run(
    `INSERT INTO exception_photos (id, voyage_id, hold_id, record_type, record_id,
      photo_path, photo_data, description, exception_type)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id, data.voyage_id, data.hold_id, data.record_type, data.record_id,
      data.photo_path, photoData, data.description, data.exception_type
    ]
  )
  addOfflineOperation('create', 'exception_photos', id, {
    voyage_id: data.voyage_id,
    hold_id: data.hold_id,
    record_type: data.record_type,
    record_id: data.record_id,
    photo_path: data.photo_path,
    description: data.description,
    exception_type: data.exception_type
  })
  return id
})

ipcMain.handle('photo:list', async (_, voyageId: string, recordType?: string, recordId?: string) => {
  let sql = 'SELECT id, voyage_id, hold_id, record_type, record_id, photo_path, description, exception_type, created_at FROM exception_photos WHERE voyage_id = ?'
  const args: any[] = [voyageId]
  if (recordType) {
    sql += ' AND record_type = ?'
    args.push(recordType)
  }
  if (recordId) {
    sql += ' AND record_id = ?'
    args.push(recordId)
  }
  sql += ' ORDER BY created_at DESC'
  const list = all(sql, args)
  return list.map((p: any) => {
    const full = get('SELECT photo_data FROM exception_photos WHERE id = ?', [p.id])
    if (full && full.photo_data) {
      const buf = full.photo_data
      p.photo_data = buf.toString ? buf.toString('base64') : Buffer.from(buf).toString('base64')
    }
    return p
  })
})

ipcMain.handle('photo:getData', async (_, id: string) => {
  const photo = get('SELECT photo_data FROM exception_photos WHERE id = ?', [id])
  if (photo && photo.photo_data) {
    const buf = photo.photo_data
    const base64 = buf.toString ? buf.toString('base64') : Buffer.from(buf).toString('base64')
    return { id, photo_data: base64 }
  }
  return null
})

ipcMain.handle('difference:list', async (_, voyageId: string) => {
  return all('SELECT * FROM differences WHERE voyage_id = ? ORDER BY created_at DESC', [voyageId])
})

ipcMain.handle('difference:calculate', async (_, voyageId: string) => {
  const holds = all('SELECT * FROM holds WHERE voyage_id = ?', [voyageId])

  run('DELETE FROM differences WHERE voyage_id = ?', [voyageId])

  let totalManifest = 0
  let totalActual = 0

  for (const hold of holds) {
    const cargoItems = all('SELECT * FROM cargo_items WHERE hold_id = ?', [hold.id])
    const wbResult = get(
      'SELECT COALESCE(SUM(net_weight), 0) as total FROM weighbridge_records WHERE hold_id = ?',
      [hold.id]
    )
    const holdActualFromWeighbridge = wbResult?.total || 0
    let holdManifest = 0

    for (const item of cargoItems) {
      holdManifest += item.manifest_weight || 0
    }

    let holdActual = holdActualFromWeighbridge > 0 ? holdActualFromWeighbridge : 0
    if (holdActual === 0) {
      for (const item of cargoItems) {
        holdActual += item.actual_weight || 0
      }
    }

    for (const item of cargoItems) {
      let itemActual = 0
      if (holdActualFromWeighbridge > 0 && holdManifest > 0) {
        itemActual = (item.manifest_weight / holdManifest) * holdActualFromWeighbridge
      } else {
        itemActual = item.actual_weight || 0
      }
      const difference = itemActual - (item.manifest_weight || 0)
      const diffPercent = item.manifest_weight > 0 ? (difference / item.manifest_weight) * 100 : 0

      if (Math.abs(difference) > 0.01) {
        const diffType = difference > 0 ? 'overflow' : 'shortage'
        const id = uuidv4()
        run(
          `INSERT INTO differences (id, voyage_id, hold_id, cargo_item_id, diff_type,
            manifest_weight, actual_weight, difference, diff_percent)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            id, voyageId, hold.id, item.id, diffType,
            item.manifest_weight || 0, itemActual, difference, diffPercent
          ]
        )
      }

      run(
        'UPDATE cargo_items SET actual_weight = ?, updated_at = datetime(\'now\', \'localtime\') WHERE id = ?',
        [itemActual, item.id]
      )
    }

    const holdDiff = holdActual - holdManifest
    run('UPDATE holds SET actual_weight = ?, difference = ? WHERE id = ?', [holdActual, holdDiff, hold.id])

    totalManifest += holdManifest
    totalActual += holdActual
  }

  const totalDiff = totalActual - totalManifest
  run(
    'UPDATE voyages SET total_cargo_weight = ?, total_actual_weight = ?, total_difference = ? WHERE id = ?',
    [totalManifest, totalActual, totalDiff, voyageId]
  )

  return {
    total_manifest: totalManifest,
    total_actual: totalActual,
    total_difference: totalDiff
  }
})

ipcMain.handle('difference:confirm', async (_, id: string, data: any) => {
  run(
    `UPDATE differences SET 
      reason = ?, reason_category = ?, confirmed = 1, confirmed_by = ?, 
      confirmed_at = datetime('now', 'localtime'), remark = ?,
      updated_at = datetime('now', 'localtime')
    WHERE id = ?`,
    [data.reason, data.reason_category, data.confirmed_by, data.remark, id]
  )
  addOfflineOperation('update', 'differences', id, data)
  return true
})

ipcMain.handle('handover:generate', async (_, voyageId: string) => {
  const voyage = get('SELECT * FROM voyages WHERE id = ?', [voyageId])
  if (!voyage) return null

  const holds = all('SELECT * FROM holds WHERE voyage_id = ?', [voyageId])
  const differences = all('SELECT * FROM differences WHERE voyage_id = ?', [voyageId])

  const orderNo = `HJ${dayjs().format('YYYYMMDDHHmmss')}`
  const content = JSON.stringify({ voyage, holds, differences })

  let handover = get('SELECT * FROM handover_orders WHERE voyage_id = ?', [voyageId])

  if (handover) {
    run(
      `UPDATE handover_orders SET 
        order_no = ?, issue_date = ?, content = ?, 
        total_manifest_weight = ?, total_actual_weight = ?, total_difference = ?,
        updated_at = datetime('now', 'localtime')
      WHERE id = ?`,
      [
        orderNo, dayjs().format('YYYY-MM-DD HH:mm:ss'), content,
        voyage.total_cargo_weight, voyage.total_actual_weight, voyage.total_difference, handover.id
      ]
    )
    handover = get('SELECT * FROM handover_orders WHERE id = ?', [handover.id])
  } else {
    const id = uuidv4()
    run(
      `INSERT INTO handover_orders (id, voyage_id, order_no, issue_date,
        total_manifest_weight, total_actual_weight, total_difference, content, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'issued')`,
      [
        id, voyageId, orderNo, dayjs().format('YYYY-MM-DD HH:mm:ss'),
        voyage.total_cargo_weight, voyage.total_actual_weight, voyage.total_difference, content
      ]
    )
    handover = get('SELECT * FROM handover_orders WHERE id = ?', [id])
  }

  return handover
})

ipcMain.handle('handover:get', async (_, voyageId: string) => {
  return get('SELECT * FROM handover_orders WHERE voyage_id = ?', [voyageId])
})

ipcMain.handle('driverSignoff:list', async (_, handoverId: string) => {
  return all('SELECT * FROM driver_signoffs WHERE handover_id = ? ORDER BY created_at DESC', [handoverId])
})

ipcMain.handle('driverSignoff:create', async (_, data: any) => {
  const id = uuidv4()
  run(
    `INSERT INTO driver_signoffs (id, handover_id, driver, vehicle_no, cargo_weight, sign_date, remark)
    VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      id, data.handover_id, data.driver, data.vehicle_no,
      data.cargo_weight || 0, data.sign_date, data.remark
    ]
  )
  addOfflineOperation('create', 'driver_signoffs', id, data)
  return id
})

ipcMain.handle('offline:listPending', async () => {
  return all("SELECT * FROM offline_queue WHERE status = 'pending' ORDER BY created_at", [])
})

ipcMain.handle('offline:markSynced', async (_, id: number) => {
  run(
    `UPDATE offline_queue SET status = 'synced', synced_at = datetime('now', 'localtime') WHERE id = ?`,
    [id]
  )
  return true
})

ipcMain.handle('offline:sync', async () => {
  const pending = all("SELECT * FROM offline_queue WHERE status = 'pending'", [])
  for (const item of pending) {
    run(
      `UPDATE offline_queue SET status = 'synced', retry_count = retry_count + 1, 
        synced_at = datetime('now', 'localtime') WHERE id = ?`,
      [item.id]
    )
  }
  return { synced: pending.length }
})

ipcMain.handle('report:daily', async (_, date: string) => {
  const startOfDay = `${date} 00:00:00`
  const endOfDay = `${date} 23:59:59`

  const workSessions = all(
    `SELECT ws.*, v.voyage_no, v.vessel_name 
    FROM work_sessions ws 
    LEFT JOIN voyages v ON ws.voyage_id = v.id
    WHERE ws.created_at BETWEEN ? AND ?
    ORDER BY ws.created_at`,
    [startOfDay, endOfDay]
  )

  const weighbridgeRecords = all(
    `SELECT wr.*, v.voyage_no, v.vessel_name 
    FROM weighbridge_records wr 
    LEFT JOIN voyages v ON wr.voyage_id = v.id
    WHERE wr.created_at BETWEEN ? AND ?
    ORDER BY wr.created_at`,
    [startOfDay, endOfDay]
  )

  const grabRecords = all(
    `SELECT gr.*, v.voyage_no, v.vessel_name 
    FROM grab_records gr 
    LEFT JOIN voyages v ON gr.voyage_id = v.id
    WHERE gr.created_at BETWEEN ? AND ?
    ORDER BY gr.created_at`,
    [startOfDay, endOfDay]
  )

  return {
    date,
    work_sessions: workSessions,
    weighbridge_records: weighbridgeRecords,
    grab_records: grabRecords,
    total_weight: weighbridgeRecords.reduce((sum, r) => sum + (r.net_weight || 0), 0),
    total_grab_count: grabRecords.reduce((sum, r) => sum + (r.grab_count || 0), 0)
  }
})

ipcMain.handle('report:exportDaily', async (_, date: string, filePath: string) => {
  const startOfDay = `${date} 00:00:00`
  const endOfDay = `${date} 23:59:59`

  const workSessions = all(
    `SELECT ws.*, v.voyage_no, v.vessel_name 
    FROM work_sessions ws 
    LEFT JOIN voyages v ON ws.voyage_id = v.id
    WHERE ws.created_at BETWEEN ? AND ?
    ORDER BY ws.created_at`,
    [startOfDay, endOfDay]
  )

  const weighbridgeRecords = all(
    `SELECT wr.*, v.voyage_no, v.vessel_name 
    FROM weighbridge_records wr 
    LEFT JOIN voyages v ON wr.voyage_id = v.id
    WHERE wr.created_at BETWEEN ? AND ?
    ORDER BY wr.created_at`,
    [startOfDay, endOfDay]
  )

  const grabRecords = all(
    `SELECT gr.*, v.voyage_no, v.vessel_name 
    FROM grab_records gr 
    LEFT JOIN voyages v ON gr.voyage_id = v.id
    WHERE gr.created_at BETWEEN ? AND ?
    ORDER BY gr.created_at`,
    [startOfDay, endOfDay]
  )

  const data = {
    date,
    work_sessions: workSessions,
    weighbridge_records: weighbridgeRecords,
    grab_records: grabRecords,
    total_weight: weighbridgeRecords.reduce((sum, r) => sum + (r.net_weight || 0), 0),
    total_grab_count: grabRecords.reduce((sum, r) => sum + (r.grab_count || 0), 0)
  }

  const workbook = new ExcelJS.Workbook()

  const sheet1 = workbook.addWorksheet('作业统计')
  sheet1.columns = [
    { header: '日期', key: 'date', width: 15 },
    { header: '过磅总吨数(吨)', key: 'total_weight', width: 20 },
    { header: '抓斗总次数', key: 'total_grab_count', width: 15 },
    { header: '作业班次数量', key: 'session_count', width: 15 },
  ]
  sheet1.addRow({
    date,
    total_weight: data.total_weight.toFixed(2),
    total_grab_count: data.total_grab_count,
    session_count: data.work_sessions.length
  })

  const sheet2 = workbook.addWorksheet('过磅记录')
  sheet2.columns = [
    { header: '时间', key: 'created_at', width: 20 },
    { header: '航次号', key: 'voyage_no', width: 20 },
    { header: '船名', key: 'vessel_name', width: 15 },
    { header: '过磅单号', key: 'ticket_no', width: 20 },
    { header: '车牌号', key: 'vehicle_no', width: 15 },
    { header: '司机', key: 'driver', width: 10 },
    { header: '毛重(吨)', key: 'gross_weight', width: 12 },
    { header: '皮重(吨)', key: 'tare_weight', width: 12 },
    { header: '净重(吨)', key: 'net_weight', width: 12 },
  ]
  for (const r of data.weighbridge_records) sheet2.addRow(r)

  const sheet3 = workbook.addWorksheet('抓斗记录')
  sheet3.columns = [
    { header: '时间', key: 'created_at', width: 20 },
    { header: '航次号', key: 'voyage_no', width: 20 },
    { header: '船名', key: 'vessel_name', width: 15 },
    { header: '抓斗号', key: 'grab_no', width: 12 },
    { header: '作业次数', key: 'grab_count', width: 12 },
    { header: '货物吨数', key: 'cargo_weight', width: 12 },
    { header: '操作员', key: 'operator', width: 10 },
  ]
  for (const r of data.grab_records) sheet3.addRow(r)

  await workbook.xlsx.writeFile(filePath)
  return true
})
