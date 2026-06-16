declare global {
  interface Window {
    electronAPI?: {
      ipcInvoke: (channel: string, ...args: any[]) => Promise<any>
    }
  }
}

function invoke(channel: string, ...args: any[]): Promise<any> {
  if (window.electronAPI) {
    return window.electronAPI.ipcInvoke(channel, ...args)
  }
  return Promise.reject(new Error('Electron API not available'))
}

export const api = {
  voyage: {
    list: (params: { page?: number; pageSize?: number; keyword?: string; status?: string; start_date?: string; end_date?: string; date_field?: string }) =>
      invoke('voyage:list', params),
    get: (id: string) => invoke('voyage:get', id),
    create: (data: any) => invoke('voyage:create', data),
    update: (id: string, data: any) => invoke('voyage:update', id, data),
    delete: (id: string) => invoke('voyage:delete', id),
    importManifest: (filePath: string) => invoke('voyage:importManifest', filePath),
  },
  hold: {
    list: (voyageId: string) => invoke('hold:list', voyageId),
    get: (id: string) => invoke('hold:get', id),
    update: (id: string, data: any) => invoke('hold:update', id, data),
  },
  cargoItem: {
    list: (holdId: string) => invoke('cargoItem:list', holdId),
    update: (id: string, data: any) => invoke('cargoItem:update', id, data),
  },
  workSession: {
    list: (voyageId: string, holdId?: string) => invoke('workSession:list', voyageId, holdId),
    create: (data: any) => invoke('workSession:create', data),
    end: (id: string, endTime: string) => invoke('workSession:end', id, endTime),
  },
  grabRecord: {
    list: (voyageId: string, holdId?: string) => invoke('grabRecord:list', voyageId, holdId),
    create: (data: any) => invoke('grabRecord:create', data),
  },
  weighbridge: {
    list: (voyageId: string, holdId?: string) => invoke('weighbridge:list', voyageId, holdId),
    create: (data: any) => invoke('weighbridge:create', data),
  },
  photo: {
    add: (data: any) => invoke('photo:add', data),
    list: (voyageId: string, recordType?: string, recordId?: string) =>
      invoke('photo:list', voyageId, recordType, recordId),
    getData: (id: string) => invoke('photo:getData', id),
  },
  difference: {
    list: (voyageId: string) => invoke('difference:list', voyageId),
    calculate: (voyageId: string) => invoke('difference:calculate', voyageId),
    confirm: (id: string, data: any) => invoke('difference:confirm', id, data),
  },
  handover: {
    generate: (voyageId: string) => invoke('handover:generate', voyageId),
    get: (voyageId: string) => invoke('handover:get', voyageId),
  },
  driverSignoff: {
    list: (handoverId: string) => invoke('driverSignoff:list', handoverId),
    create: (data: any) => invoke('driverSignoff:create', data),
  },
  offline: {
    listPending: () => invoke('offline:listPending'),
    markSynced: (id: number) => invoke('offline:markSynced', id),
    sync: () => invoke('offline:sync'),
  },
  report: {
    daily: (date: string) => invoke('report:daily', date),
    exportDaily: (date: string, filePath: string) =>
      invoke('report:exportDaily', date, filePath),
  },
  dialog: {
    selectFile: (filters?: any[]) => invoke('select-file', filters),
    selectDirectory: () => invoke('select-directory'),
    saveDialog: (options: any) => invoke('save-dialog', options),
  },
  print: {
    content: (html: string) => invoke('print-content', html),
  },
}
