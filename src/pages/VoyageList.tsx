import { useState, useEffect } from 'react'
import {
  Table,
  Button,
  Space,
  Input,
  Select,
  Modal,
  Form,
  DatePicker,
  message,
  Tag,
  Popconfirm,
  Row,
  Col,
  Card,
  Statistic,
} from 'antd'
import {
  PlusOutlined,
  ImportOutlined,
  EditOutlined,
  DeleteOutlined,
  CheckOutlined,
  ExportOutlined,
  SearchOutlined,
  ReloadOutlined,
} from '@ant-design/icons'
import type { Voyage } from '../types'
import { api } from '../utils/api'
import { useAppStore } from '../store'
import dayjs from 'dayjs'
import { useNavigate } from 'react-router-dom'

const { RangePicker } = DatePicker

const statusMap: Record<string, { color: string; text: string }> = {
  pending: { color: 'orange', text: '待作业' },
  in_progress: { color: 'blue', text: '作业中' },
  completed: { color: 'green', text: '已完成' },
  cancelled: { color: 'red', text: '已取消' },
}

function VoyageList() {
  const navigate = useNavigate()
  const { setCurrentVoyage, currentVoyage } = useAppStore()
  const [loading, setLoading] = useState(false)
  const [data, setData] = useState<Voyage[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [keyword, setKeyword] = useState('')
  const [status, setStatus] = useState<string>()
  const [dateRange, setDateRange] = useState<any>()
  const [dateField, setDateField] = useState<string>('arrival_date')
  const [modalVisible, setModalVisible] = useState(false)
  const [editRecord, setEditRecord] = useState<Voyage | null>(null)
  const [form] = Form.useForm()
  const [dailyModalVisible, setDailyModalVisible] = useState(false)
  const [dailyDate, setDailyDate] = useState<any>(dayjs())
  const [dailyData, setDailyData] = useState<any>(null)

  const fetchData = async () => {
    setLoading(true)
    try {
      const params: any = { page, pageSize, keyword, status, date_field: dateField }
      if (dateRange && dateRange.length === 2) {
        params.start_date = dateRange[0].format('YYYY-MM-DD')
        params.end_date = dateRange[1].format('YYYY-MM-DD')
      }
      const result = await api.voyage.list(params)
      setData(result.list)
      setTotal(result.total)
    } catch (e: any) {
      message.error('加载失败：' + e.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchData()
  }, [page, pageSize])

  const handleSearch = () => {
    setPage(1)
    fetchData()
  }

  const handleReset = () => {
    setKeyword('')
    setStatus(undefined)
    setDateRange(null)
    setDateField('arrival_date')
    setPage(1)
    setTimeout(fetchData, 100)
  }

  const handleCreate = () => {
    setEditRecord(null)
    form.resetFields()
    setModalVisible(true)
  }

  const handleEdit = (record: Voyage) => {
    setEditRecord(record)
    form.setFieldsValue({
      ...record,
      arrival_date: record.arrival_date ? dayjs(record.arrival_date) : null,
      departure_date: record.departure_date ? dayjs(record.departure_date) : null,
    })
    setModalVisible(true)
  }

  const handleDelete = async (id: string) => {
    try {
      await api.voyage.delete(id)
      message.success('删除成功')
      if (currentVoyage?.id === id) {
        setCurrentVoyage(null)
      }
      fetchData()
    } catch (e: any) {
      message.error('删除失败：' + e.message)
    }
  }

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields()
      values.arrival_date = values.arrival_date ? values.arrival_date.format('YYYY-MM-DD') : null
      values.departure_date = values.departure_date ? values.departure_date.format('YYYY-MM-DD') : null

      if (editRecord) {
        await api.voyage.update(editRecord.id, values)
        message.success('更新成功')
      } else {
        await api.voyage.create(values)
        message.success('创建成功')
      }
      setModalVisible(false)
      fetchData()
    } catch (e: any) {
      if (e.errorFields) return
      message.error('保存失败：' + e.message)
    }
  }

  const handleSelectVoyage = async (record: Voyage) => {
    const fullData = await api.voyage.get(record.id)
    setCurrentVoyage(fullData)
    message.success(`已选择航次：${record.voyage_no}`)
    navigate('/holds')
  }

  const handleImport = async () => {
    const result = await api.dialog.selectFile([
      { name: 'Excel Files', extensions: ['xlsx', 'xls', 'csv'] },
    ])
    if (result.canceled || result.filePaths.length === 0) return

    try {
      setLoading(true)
      const voyageId = await api.voyage.importManifest(result.filePaths[0])
      message.success('舱单导入成功')
      const newVoyage = await api.voyage.get(voyageId)
      setCurrentVoyage(newVoyage)
      fetchData()
      navigate('/holds')
    } catch (e: any) {
      message.error('导入失败：' + e.message)
    } finally {
      setLoading(false)
    }
  }

  const handleDailyReport = async () => {
    try {
      const data = await api.report.daily(dailyDate.format('YYYY-MM-DD'))
      setDailyData(data)
      setDailyModalVisible(true)
    } catch (e: any) {
      message.error('获取日报失败：' + e.message)
    }
  }

  const handleExportDaily = async () => {
    const result = await api.dialog.saveDialog({
      title: '导出日报',
      defaultPath: `日报_${dailyDate.format('YYYYMMDD')}.xlsx`,
      filters: [{ name: 'Excel', extensions: ['xlsx'] }],
    })
    if (result.canceled || !result.filePath) return
    try {
      await api.report.exportDaily(dailyDate.format('YYYY-MM-DD'), result.filePath)
      message.success('导出成功')
    } catch (e: any) {
      message.error('导出失败：' + e.message)
    }
  }

  const columns = [
    {
      title: '航次号',
      dataIndex: 'voyage_no',
      key: 'voyage_no',
      width: 140,
      fixed: 'left' as const,
    },
    {
      title: '船名',
      dataIndex: 'vessel_name',
      key: 'vessel_name',
      width: 120,
    },
    {
      title: '船号',
      dataIndex: 'vessel_no',
      key: 'vessel_no',
      width: 100,
    },
    {
      title: '航线',
      dataIndex: 'route',
      key: 'route',
      width: 120,
    },
    {
      title: '货种',
      dataIndex: 'cargo_type',
      key: 'cargo_type',
      width: 100,
    },
    {
      title: '起运港',
      dataIndex: 'departure_port',
      key: 'departure_port',
      width: 100,
    },
    {
      title: '到达港',
      dataIndex: 'arrival_port',
      key: 'arrival_port',
      width: 100,
    },
    {
      title: '到港日期',
      dataIndex: 'arrival_date',
      key: 'arrival_date',
      width: 120,
    },
    {
      title: '舱单总吨',
      dataIndex: 'total_cargo_weight',
      key: 'total_cargo_weight',
      width: 100,
      render: (v: number) => v?.toFixed(2) || '0',
    },
    {
      title: '实际总吨',
      dataIndex: 'total_actual_weight',
      key: 'total_actual_weight',
      width: 100,
      render: (v: number) => v?.toFixed(2) || '0',
    },
    {
      title: '差额',
      dataIndex: 'total_difference',
      key: 'total_difference',
      width: 100,
      render: (v: number) => (
        <span className={v < 0 ? 'difference-shortage' : v > 0 ? 'difference-overflow' : ''}>
          {v ? v.toFixed(2) : '0'}
        </span>
      ),
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 90,
      render: (status: string) => {
        const s = statusMap[status] || { color: 'default', text: status }
        return <Tag color={s.color}>{s.text}</Tag>
      },
    },
    {
      title: '创建时间',
      dataIndex: 'created_at',
      key: 'created_at',
      width: 160,
    },
    {
      title: '操作',
      key: 'action',
      fixed: 'right' as const,
      width: 200,
      render: (_: any, record: Voyage) => (
        <Space size="small">
          <Button
            type="primary"
            size="small"
            icon={<CheckOutlined />}
            onClick={() => handleSelectVoyage(record)}
          >
            选择
          </Button>
          <Button size="small" icon={<EditOutlined />} onClick={() => handleEdit(record)}>
            编辑
          </Button>
          <Popconfirm title="确定删除？" onConfirm={() => handleDelete(record.id)}>
            <Button size="small" danger icon={<DeleteOutlined />} />
          </Popconfirm>
        </Space>
      ),
    },
  ]

  return (
    <div>
      <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
        <Col span={6}>
          <Card>
            <Statistic title="总航次数" value={total} />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic
              title="作业中"
              value={data.filter((d) => d.status === 'in_progress').length}
              valueStyle={{ color: '#1890ff' }}
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic
              title="已完成"
              value={data.filter((d) => d.status === 'completed').length}
              valueStyle={{ color: '#52c41a' }}
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic
              title="待作业"
              value={data.filter((d) => d.status === 'pending').length}
              valueStyle={{ color: '#fa8c16' }}
            />
          </Card>
        </Col>
      </Row>

      <Card style={{ marginBottom: 16 }}>
        <Row gutter={[16, 16]} align="middle">
          <Col>
            <Input
              placeholder="搜索航次号/船名/货种"
              prefix={<SearchOutlined />}
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              style={{ width: 240 }}
              onPressEnter={handleSearch}
            />
          </Col>
          <Col>
            <Select
              placeholder="状态"
              value={status}
              onChange={setStatus}
              style={{ width: 140 }}
              allowClear
              options={[
                { value: 'pending', label: '待作业' },
                { value: 'in_progress', label: '作业中' },
                { value: 'completed', label: '已完成' },
                { value: 'cancelled', label: '已取消' },
              ]}
            />
          </Col>
          <Col>
            <Select
              placeholder="日期字段"
              value={dateField}
              onChange={setDateField}
              style={{ width: 140 }}
              options={[
                { value: 'arrival_date', label: '到港日期' },
                { value: 'created_at', label: '创建日期' },
              ]}
            />
          </Col>
          <Col>
            <RangePicker value={dateRange} onChange={setDateRange} />
          </Col>
          <Col>
            <Space>
              <Button type="primary" icon={<SearchOutlined />} onClick={handleSearch}>
                查询
              </Button>
              <Button icon={<ReloadOutlined />} onClick={handleReset}>
                重置
              </Button>
            </Space>
          </Col>
        </Row>
      </Card>

      <Card
        title="航次列表"
        extra={
          <Space>
            <Button icon={<ExportOutlined />} onClick={handleDailyReport}>
              日报
            </Button>
            <Button type="primary" icon={<ImportOutlined />} onClick={handleImport}>
              导入舱单
            </Button>
            <Button type="primary" icon={<PlusOutlined />} onClick={handleCreate}>
              新建航次
            </Button>
          </Space>
        }
      >
        <Table
          loading={loading}
          columns={columns}
          dataSource={data}
          rowKey="id"
          scroll={{ x: 1400 }}
          pagination={{
            current: page,
            pageSize,
            total,
            showSizeChanger: true,
            showQuickJumper: true,
            showTotal: (t) => `共 ${t} 条`,
            onChange: (p, ps) => {
              setPage(p)
              setPageSize(ps)
            },
          }}
        />
      </Card>

      <Modal
        title={editRecord ? '编辑航次' : '新建航次'}
        open={modalVisible}
        onOk={handleSubmit}
        onCancel={() => setModalVisible(false)}
        width={600}
        destroyOnClose
      >
        <Form form={form} layout="vertical">
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item
                label="航次号"
                name="voyage_no"
                rules={[{ required: true, message: '请输入航次号' }]}
              >
                <Input placeholder="请输入航次号" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                label="船名"
                name="vessel_name"
                rules={[{ required: true, message: '请输入船名' }]}
              >
                <Input placeholder="请输入船名" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="船号" name="vessel_no">
                <Input placeholder="请输入船号" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="航线" name="route">
                <Input placeholder="请输入航线" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="货种" name="cargo_type">
                <Input placeholder="请输入货种" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="状态" name="status">
                <Select
                  options={[
                    { value: 'pending', label: '待作业' },
                    { value: 'in_progress', label: '作业中' },
                    { value: 'completed', label: '已完成' },
                    { value: 'cancelled', label: '已取消' },
                  ]}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="起运港" name="departure_port">
                <Input placeholder="请输入起运港" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="到达港" name="arrival_port">
                <Input placeholder="请输入到达港" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="到港日期" name="arrival_date">
                <DatePicker style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="离港日期" name="departure_date">
                <DatePicker style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={24}>
              <Form.Item label="备注" name="remark">
                <Input.TextArea rows={3} placeholder="请输入备注" />
              </Form.Item>
            </Col>
          </Row>
        </Form>
      </Modal>

      <Modal
        title="日报详情"
        open={dailyModalVisible}
        onCancel={() => setDailyModalVisible(false)}
        width={1000}
        footer={
          <Space>
            <Button onClick={handleExportDaily} icon={<ExportOutlined />}>
              导出Excel
            </Button>
            <DatePicker value={dailyDate} onChange={setDailyDate} />
            <Button type="primary" onClick={handleDailyReport}>
              查询
            </Button>
          </Space>
        }
      >
        {dailyData && (
          <div>
            <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
              <Col span={8}>
                <Card>
                  <Statistic title="过磅总吨数(吨)" value={parseFloat(dailyData.total_weight.toFixed(2))} />
                </Card>
              </Col>
              <Col span={8}>
                <Card>
                  <Statistic title="抓斗总次数" value={dailyData.total_grab_count} />
                </Card>
              </Col>
              <Col span={8}>
                <Card>
                  <Statistic title="作业班次" value={dailyData.work_sessions.length} />
                </Card>
              </Col>
            </Row>
            <h3 style={{ marginBottom: 12 }}>过磅记录</h3>
            <Table
              size="small"
              dataSource={dailyData.weighbridge_records}
              rowKey="id"
              pagination={false}
              columns={[
                { title: '时间', dataIndex: 'created_at', width: 160 },
                { title: '航次', dataIndex: 'voyage_no' },
                { title: '船名', dataIndex: 'vessel_name' },
                { title: '单号', dataIndex: 'ticket_no' },
                { title: '车牌', dataIndex: 'vehicle_no' },
                { title: '司机', dataIndex: 'driver' },
                { title: '毛重', dataIndex: 'gross_weight', render: (v) => v?.toFixed(2) },
                { title: '皮重', dataIndex: 'tare_weight', render: (v) => v?.toFixed(2) },
                { title: '净重', dataIndex: 'net_weight', render: (v) => v?.toFixed(2) },
              ]}
            />
            <h3 style={{ margin: '20px 0 12px' }}>抓斗记录</h3>
            <Table
              size="small"
              dataSource={dailyData.grab_records}
              rowKey="id"
              pagination={false}
              columns={[
                { title: '时间', dataIndex: 'created_at', width: 160 },
                { title: '航次', dataIndex: 'voyage_no' },
                { title: '船名', dataIndex: 'vessel_name' },
                { title: '抓斗号', dataIndex: 'grab_no' },
                { title: '次数', dataIndex: 'grab_count' },
                { title: '吨数', dataIndex: 'cargo_weight', render: (v) => v?.toFixed(2) },
                { title: '操作员', dataIndex: 'operator' },
              ]}
            />
          </div>
        )}
      </Modal>
    </div>
  )
}

export default VoyageList
