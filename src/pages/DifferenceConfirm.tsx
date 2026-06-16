import { useState, useEffect } from 'react'
import {
  Card,
  Table,
  Button,
  Modal,
  Form,
  Input,
  Select,
  message,
  Empty,
  Row,
  Col,
  Statistic,
  Space,
  Tag,
  Divider,
  Descriptions,
  InputNumber,
  Tabs,
  List,
  DatePicker,
} from 'antd'
import {
  CalculatorOutlined,
  FileTextOutlined,
  PrinterOutlined,
  CheckCircleOutlined,
  ExclamationCircleOutlined,
  PlusOutlined,
  ReloadOutlined,
} from '@ant-design/icons'
import { useAppStore } from '../store'
import { api } from '../utils/api'
import type { Difference, HandoverOrder, DriverSignoff, Hold } from '../types'
import dayjs from 'dayjs'

const reasonCategories = [
  { value: 'measurement', label: '计量误差' },
  { value: 'moisture', label: '水分变化' },
  { value: 'spillage', label: '洒漏损耗' },
  { value: 'residue', label: '舱底残留' },
  { value: 'document', label: '单证错误' },
  { value: 'loading', label: '装卸差异' },
  { value: 'other', label: '其他原因' },
]

function DifferenceConfirm() {
  const { currentVoyage, setCurrentVoyage } = useAppStore()
  const [loading, setLoading] = useState(false)
  const [differences, setDifferences] = useState<Difference[]>([])
  const [holds, setHolds] = useState<Hold[]>([])
  const [handover, setHandover] = useState<HandoverOrder | null>(null)
  const [signoffs, setSignoffs] = useState<DriverSignoff[]>([])

  const [confirmModalVisible, setConfirmModalVisible] = useState(false)
  const [confirmRecord, setConfirmRecord] = useState<Difference | null>(null)
  const [confirmForm] = Form.useForm()

  const [signoffModalVisible, setSignoffModalVisible] = useState(false)
  const [signoffForm] = Form.useForm()

  const [summaryModalVisible, setSummaryModalVisible] = useState(false)

  const fetchData = async () => {
    if (!currentVoyage) return
    setLoading(true)
    try {
      const [diffData, holdData, handoverData] = await Promise.all([
        api.difference.list(currentVoyage.id),
        api.hold.list(currentVoyage.id),
        api.handover.get(currentVoyage.id),
      ])
      setDifferences(diffData)
      setHolds(holdData)
      setHandover(handoverData)
      if (handoverData) {
        const signoffData = await api.driverSignoff.list(handoverData.id)
        setSignoffs(signoffData)
      }
    } catch (e: any) {
      message.error('加载失败：' + e.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (currentVoyage) {
      fetchData()
    }
  }, [currentVoyage])

  if (!currentVoyage) {
    return (
      <div style={{ textAlign: 'center', padding: 100 }}>
        <Empty description="请先在航次列表中选择一个航次" />
      </div>
    )
  }

  const shortageItems = differences.filter((d) => d.diff_type === 'shortage')
  const overflowItems = differences.filter((d) => d.diff_type === 'overflow')
  const confirmedCount = differences.filter((d) => d.confirmed).length

  const totalShortage = shortageItems.reduce((s, d) => s + Math.abs(d.difference), 0)
  const totalOverflow = overflowItems.reduce((s, d) => s + d.difference, 0)

  const handleCalculate = async () => {
    try {
      const result = await api.difference.calculate(currentVoyage.id)
      message.success(
        `计算完成：舱单 ${result.total_manifest.toFixed(2)}吨，实际 ${result.total_actual.toFixed(2)}吨，差额 ${(
          result.total_actual - result.total_manifest
        ).toFixed(2)}吨`
      )
      const fullData = await api.voyage.get(currentVoyage.id)
      setCurrentVoyage(fullData)
      fetchData()
    } catch (e: any) {
      message.error('计算失败：' + e.message)
    }
  }

  const handleConfirm = (record: Difference) => {
    setConfirmRecord(record)
    confirmForm.resetFields()
    confirmForm.setFieldsValue({
      reason_category: record.reason_category,
      reason: record.reason,
      remark: record.remark,
    })
    setConfirmModalVisible(true)
  }

  const handleSubmitConfirm = async () => {
    if (!confirmRecord) return
    try {
      const values = await confirmForm.validateFields()
      values.confirmed_by = '理货员'
      await api.difference.confirm(confirmRecord.id, values)
      message.success('差异确认成功')
      setConfirmModalVisible(false)
      fetchData()
    } catch (e: any) {
      if (e.errorFields) return
      message.error('保存失败：' + e.message)
    }
  }

  const handleGenerateHandover = async () => {
    try {
      const result = await api.handover.generate(currentVoyage.id)
      if (result) {
        message.success('交接单生成成功')
        setHandover(result)
        const signoffData = await api.driverSignoff.list(result.id)
        setSignoffs(signoffData)
      }
    } catch (e: any) {
      message.error('生成失败：' + e.message)
    }
  }

  const handleAddSignoff = () => {
    signoffForm.resetFields()
    signoffForm.setFieldsValue({
      sign_date: dayjs(),
    })
    setSignoffModalVisible(true)
  }

  const handleSubmitSignoff = async () => {
    if (!handover) return
    try {
      const values = await signoffForm.validateFields()
      values.handover_id = handover.id
      values.sign_date = values.sign_date?.format('YYYY-MM-DD HH:mm:ss')
      await api.driverSignoff.create(values)
      message.success('签认记录添加成功')
      setSignoffModalVisible(false)
      const data = await api.driverSignoff.list(handover.id)
      setSignoffs(data)
    } catch (e: any) {
      if (e.errorFields) return
      message.error('保存失败：' + e.message)
    }
  }

  const generateHandoverHTML = () => {
    if (!handover) return ''
    const voyage = currentVoyage
    const content = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <title>货物交接单</title>
        <style>
          body { font-family: "SimSun", "Microsoft YaHei", serif; padding: 40px; }
          .title { text-align: center; font-size: 28px; font-weight: bold; margin-bottom: 10px; }
          .subtitle { text-align: center; font-size: 14px; margin-bottom: 30px; color: #666; }
          .info-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin-bottom: 20px; font-size: 14px; }
          .info-item { padding: 6px 0; }
          .info-item span:first-child { color: #666; margin-right: 8px; }
          table { width: 100%; border-collapse: collapse; margin-bottom: 20px; font-size: 14px; }
          th, td { border: 1px solid #333; padding: 8px 12px; text-align: center; }
          th { background: #f5f5f5; font-weight: bold; }
          .summary { margin-top: 20px; padding: 16px; background: #f9f9f9; border: 1px solid #ddd; font-size: 15px; }
          .summary-row { display: flex; justify-content: space-between; padding: 4px 0; }
          .signatures { display: flex; justify-content: space-between; margin-top: 80px; }
          .signature-box { text-align: center; width: 200px; }
          .signature-line { border-bottom: 1px solid #333; margin-bottom: 8px; height: 40px; }
          .footer { text-align: center; margin-top: 40px; font-size: 12px; color: #999; }
          .page-break { page-break-before: always; }
        </style>
      </head>
      <body>
        <div class="title">散货码头货物交接单</div>
        <div class="subtitle">单据编号：${handover.order_no} &nbsp;&nbsp; 开具日期：${handover.issue_date}</div>
        
        <div class="info-grid">
          <div class="info-item"><span>航次号：</span>${voyage.voyage_no}</div>
          <div class="info-item"><span>船名：</span>${voyage.vessel_name}</div>
          <div class="info-item"><span>船号：</span>${voyage.vessel_no || '-'}</div>
          <div class="info-item"><span>货种：</span>${voyage.cargo_type || '-'}</div>
          <div class="info-item"><span>起运港：</span>${voyage.departure_port || '-'}</div>
          <div class="info-item"><span>到达港：</span>${voyage.arrival_port || '-'}</div>
        </div>

        <table>
          <thead>
            <tr>
              <th>序号</th>
              <th>舱位</th>
              <th>货名</th>
              <th>舱单吨数(吨)</th>
              <th>实际吨数(吨)</th>
              <th>差额(吨)</th>
              <th>差异率(%)</th>
              <th>类型</th>
              <th>原因</th>
            </tr>
          </thead>
          <tbody>
            ${differences
              .map(
                (d, i) => `
              <tr>
                <td>${i + 1}</td>
                <td>${holds.find((h) => h.id === d.hold_id)?.hold_no || '-'}</td>
                <td>-</td>
                <td>${d.manifest_weight.toFixed(2)}</td>
                <td>${d.actual_weight.toFixed(2)}</td>
                <td style="color:${d.difference < 0 ? 'red' : d.difference > 0 ? 'green' : 'black'};font-weight:bold">${d.difference.toFixed(2)}</td>
                <td>${d.diff_percent.toFixed(2)}</td>
                <td>${d.diff_type === 'shortage' ? '短装' : '溢装'}</td>
                <td>${d.reason_category || '-'}</td>
              </tr>
            `
              )
              .join('')}
            ${
              differences.length === 0
                ? '<tr><td colspan="9">无差异记录</td></tr>'
                : ''
            }
          </tbody>
        </table>

        <div class="summary">
          <div class="summary-row"><strong>舱单总重量：</strong><span>${handover.total_manifest_weight.toFixed(2)} 吨</span></div>
          <div class="summary-row"><strong>实际总重量：</strong><span>${handover.total_actual_weight.toFixed(2)} 吨</span></div>
          <div class="summary-row">
            <strong>装卸总差额：</strong>
            <span style="color:${handover.total_difference < 0 ? 'red' : handover.total_difference > 0 ? 'green' : 'black'};font-weight:bold;font-size:16px">
              ${handover.total_difference >= 0 ? '+' : ''}${handover.total_difference.toFixed(2)} 吨
            </span>
          </div>
          <div class="summary-row"><strong>短装合计：</strong><span style="color:red">${totalShortage.toFixed(2)} 吨</span></div>
          <div class="summary-row"><strong>溢装合计：</strong><span style="color:green">${totalOverflow.toFixed(2)} 吨</span></div>
        </div>

        <div class="signatures">
          <div class="signature-box">
            <div class="signature-line"></div>
            <div>船方签字：</div>
            <div style="font-size:12px;color:#999">日期：</div>
          </div>
          <div class="signature-box">
            <div class="signature-line"></div>
            <div>理货员签字：</div>
            <div style="font-size:12px;color:#999">日期：</div>
          </div>
          <div class="signature-box">
            <div class="signature-line"></div>
            <div>货主/代理签字：</div>
            <div style="font-size:12px;color:#999">日期：</div>
          </div>
        </div>

        <div class="footer">本交接单一式三份，船方、码头、货主各执一份</div>
      </body>
      </html>
    `
    return content
  }

  const generateSignoffHTML = () => {
    if (!handover) return ''
    const content = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <title>司机签认页</title>
        <style>
          body { font-family: "SimSun", "Microsoft YaHei", serif; padding: 30px; }
          .title { text-align: center; font-size: 22px; font-weight: bold; margin-bottom: 20px; }
          .header { margin-bottom: 20px; font-size: 14px; }
          .header-item { padding: 4px 0; }
          table { width: 100%; border-collapse: collapse; font-size: 14px; }
          th, td { border: 1px solid #333; padding: 8px; text-align: center; }
          th { background: #f5f5f5; }
          .sign-area { margin-top: 20px; }
          .sign-row { display: flex; margin-bottom: 20px; }
          .sign-cell { flex: 1; padding: 10px; }
          .sign-line { border-bottom: 1px solid #333; height: 50px; }
          .sign-label { text-align: center; margin-top: 4px; font-size: 13px; }
        </style>
      </head>
      <body>
        <div class="title">司机货物签认单</div>
        <div class="header">
          <div class="header-item"><strong>航次号：</strong>${currentVoyage.voyage_no}</div>
          <div class="header-item"><strong>船名：</strong>${currentVoyage.vessel_name}</div>
          <div class="header-item"><strong>交接单号：</strong>${handover.order_no}</div>
          <div class="header-item"><strong>开具日期：</strong>${handover.issue_date}</div>
        </div>

        <table>
          <thead>
            <tr>
              <th>序号</th>
              <th>司机姓名</th>
              <th>车牌号</th>
              <th>货物重量(吨)</th>
              <th>签认日期</th>
              <th>司机签字</th>
              <th>备注</th>
            </tr>
          </thead>
          <tbody>
            ${signoffs
              .map(
                (s, i) => `
              <tr>
                <td>${i + 1}</td>
                <td>${s.driver || ''}</td>
                <td>${s.vehicle_no || ''}</td>
                <td>${s.cargo_weight?.toFixed(2) || ''}</td>
                <td>${s.sign_date || ''}</td>
                <td style="height:50px"></td>
                <td>${s.remark || ''}</td>
              </tr>
            `
              )
              .join('')}
            ${
              signoffs.length === 0
                ? '<tr><td colspan="7" style="height:200px">暂无签认记录，请司机在此处签字确认</td></tr>'
                : ''
            }
          </tbody>
        </table>

        <div class="sign-area">
          <div class="sign-row">
            <div class="sign-cell">
              <div class="sign-line"></div>
              <div class="sign-label">理货员签字</div>
            </div>
            <div class="sign-cell">
              <div class="sign-line"></div>
              <div class="sign-label">现场负责人签字</div>
            </div>
          </div>
        </div>
      </body>
      </html>
    `
    return content
  }

  const handlePrintHandover = async () => {
    if (!handover) {
      message.warning('请先生成交接单')
      return
    }
    const html = generateHandoverHTML()
    const success = await api.print.content(html)
    if (success) {
      message.success('打印任务已发送')
    } else {
      message.error('打印失败')
    }
  }

  const handlePrintSignoff = async () => {
    if (!handover) {
      message.warning('请先生成交接单')
      return
    }
    const html = generateSignoffHTML()
    const success = await api.print.content(html)
    if (success) {
      message.success('打印任务已发送')
    } else {
      message.error('打印失败')
    }
  }

  const handleViewSummary = () => {
    setSummaryModalVisible(true)
  }

  const diffColumns = [
    {
      title: '类型',
      dataIndex: 'diff_type',
      key: 'diff_type',
      width: 80,
      render: (t: string) =>
        t === 'shortage' ? (
          <Tag color="red" icon={<ExclamationCircleOutlined />}>短装</Tag>
        ) : (
          <Tag color="green" icon={<CheckCircleOutlined />}>溢装</Tag>
        ),
    },
    {
      title: '舱位',
      dataIndex: 'hold_id',
      key: 'hold_id',
      render: (id: string) => holds.find((h) => h.id === id)?.hold_name || holds.find((h) => h.id === id)?.hold_no || '-',
    },
    {
      title: '舱单吨数',
      dataIndex: 'manifest_weight',
      key: 'manifest_weight',
      render: (v: number) => v.toFixed(2) + ' 吨',
    },
    {
      title: '实际吨数',
      dataIndex: 'actual_weight',
      key: 'actual_weight',
      render: (v: number) => v.toFixed(2) + ' 吨',
    },
    {
      title: '差额',
      dataIndex: 'difference',
      key: 'difference',
      render: (v: number) => (
        <span className={v < 0 ? 'difference-shortage' : 'difference-overflow'}>
          {v >= 0 ? '+' : ''}
          {v.toFixed(2)} 吨
        </span>
      ),
    },
    {
      title: '差异率',
      dataIndex: 'diff_percent',
      key: 'diff_percent',
      render: (v: number) => v.toFixed(2) + '%',
    },
    {
      title: '原因分类',
      dataIndex: 'reason_category',
      key: 'reason_category',
      render: (v: string) => {
        const cat = reasonCategories.find((c) => c.value === v)
        return cat?.label || v || '-'
      },
    },
    { title: '原因说明', dataIndex: 'reason', key: 'reason' },
    {
      title: '状态',
      dataIndex: 'confirmed',
      key: 'confirmed',
      render: (v: number) => (v ? <Tag color="green">已确认</Tag> : <Tag color="orange">待确认</Tag>),
    },
    {
      title: '操作',
      key: 'action',
      render: (_: any, record: Difference) => (
        <Button
          size="small"
          type={record.confirmed ? 'default' : 'primary'}
          icon={<CheckCircleOutlined />}
          onClick={() => handleConfirm(record)}
        >
          {record.confirmed ? '修改' : '确认'}
        </Button>
      ),
    },
  ]

  return (
    <div>
      <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
        <Col span={6}>
          <Card>
            <Statistic
              title="短装合计"
              value={parseFloat(totalShortage.toFixed(2))}
              suffix="吨"
              valueStyle={{ color: '#ff4d4f' }}
              prefix={<ExclamationCircleOutlined />}
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic
              title="溢装合计"
              value={parseFloat(totalOverflow.toFixed(2))}
              suffix="吨"
              valueStyle={{ color: '#52c41a' }}
              prefix={<CheckCircleOutlined />}
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic
              title="净差额"
              value={parseFloat(currentVoyage.total_difference.toFixed(2))}
              suffix="吨"
              valueStyle={{
                color: currentVoyage.total_difference < 0 ? '#ff4d4f' : '#52c41a',
              }}
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic
              title="已确认/总数"
              value={`${confirmedCount}/${differences.length}`}
              valueStyle={{ color: confirmedCount === differences.length && differences.length > 0 ? '#52c41a' : '#fa8c16' }}
            />
          </Card>
        </Col>
      </Row>

      <Card
        title="差异管理"
        style={{ marginBottom: 16 }}
        extra={
          <Space>
            <Button icon={<ReloadOutlined />} onClick={fetchData}>
              刷新
            </Button>
            <Button icon={<CalculatorOutlined />} onClick={handleCalculate}>
              重新计算差额
            </Button>
            <Button icon={<FileTextOutlined />} onClick={handleGenerateHandover}>
              {handover ? '更新交接单' : '生成交接单'}
            </Button>
            <Button icon={<FileTextOutlined />} onClick={handleViewSummary} disabled={!handover}>
              查看交接单
            </Button>
            <Button icon={<PrinterOutlined />} onClick={handlePrintHandover} disabled={!handover}>
              打印交接单
            </Button>
          </Space>
        }
      >
        <Tabs
          defaultActiveKey="all"
          items={[
            {
              key: 'all',
              label: `全部 (${differences.length})`,
              children: (
                <Table
                  loading={loading}
                  columns={diffColumns}
                  dataSource={differences}
                  rowKey="id"
                  size="middle"
                  pagination={{ pageSize: 10 }}
                />
              ),
            },
            {
              key: 'shortage',
              label: `短装 (${shortageItems.length})`,
              children: (
                <Table
                  loading={loading}
                  columns={diffColumns}
                  dataSource={shortageItems}
                  rowKey="id"
                  size="middle"
                  pagination={{ pageSize: 10 }}
                />
              ),
            },
            {
              key: 'overflow',
              label: `溢装 (${overflowItems.length})`,
              children: (
                <Table
                  loading={loading}
                  columns={diffColumns}
                  dataSource={overflowItems}
                  rowKey="id"
                  size="middle"
                  pagination={{ pageSize: 10 }}
                />
              ),
            },
          ]}
        />
      </Card>

      {handover && (
        <Card
          title="司机签认"
          extra={
            <Space>
              <Button type="primary" icon={<PlusOutlined />} onClick={handleAddSignoff}>
                添加签认
              </Button>
              <Button icon={<PrinterOutlined />} onClick={handlePrintSignoff}>
                打印签认页
              </Button>
            </Space>
          }
        >
          <Descriptions column={3} bordered size="small" style={{ marginBottom: 16 }}>
            <Descriptions.Item label="交接单号">{handover.order_no}</Descriptions.Item>
            <Descriptions.Item label="开具日期">{handover.issue_date}</Descriptions.Item>
            <Descriptions.Item label="状态">
              {handover.status === 'signed' ? <Tag color="green">已签收</Tag> : <Tag color="blue">已开具</Tag>}
            </Descriptions.Item>
          </Descriptions>

          <List
            dataSource={signoffs}
            locale={{ emptyText: '暂无签认记录' }}
            renderItem={(item) => (
              <List.Item
                actions={[
                  <span key="driver">司机: {item.driver || '-'}</span>,
                  <span key="vehicle">车牌: {item.vehicle_no || '-'}</span>,
                  <span key="weight">重量: {item.cargo_weight?.toFixed(2)} 吨</span>,
                  <span key="date">日期: {item.sign_date || '-'}</span>,
                ]}
              >
                <List.Item.Meta title={`签认记录 #${item.id.slice(0, 8)}`} description={item.remark || '无备注'} />
              </List.Item>
            )}
          />
        </Card>
      )}

      <Modal
        title="确认差异"
        open={confirmModalVisible}
        onOk={handleSubmitConfirm}
        onCancel={() => setConfirmModalVisible(false)}
        destroyOnClose
      >
        {confirmRecord && (
          <div>
            <Descriptions column={2} bordered size="small" style={{ marginBottom: 16 }}>
              <Descriptions.Item label="类型">
                {confirmRecord.diff_type === 'shortage' ? '短装' : '溢装'}
              </Descriptions.Item>
              <Descriptions.Item label="舱位">
                {holds.find((h) => h.id === confirmRecord.hold_id)?.hold_name || '-'}
              </Descriptions.Item>
              <Descriptions.Item label="舱单吨数">
                {confirmRecord.manifest_weight.toFixed(2)} 吨
              </Descriptions.Item>
              <Descriptions.Item label="实际吨数">
                {confirmRecord.actual_weight.toFixed(2)} 吨
              </Descriptions.Item>
              <Descriptions.Item label="差额">
                <span
                  className={
                    confirmRecord.difference < 0 ? 'difference-shortage' : 'difference-overflow'
                  }
                >
                  {confirmRecord.difference >= 0 ? '+' : ''}
                  {confirmRecord.difference.toFixed(2)} 吨
                </span>
              </Descriptions.Item>
              <Descriptions.Item label="差异率">
                {confirmRecord.diff_percent.toFixed(2)}%
              </Descriptions.Item>
            </Descriptions>

            <Form form={confirmForm} layout="vertical">
              <Form.Item
                label="原因分类"
                name="reason_category"
                rules={[{ required: true, message: '请选择原因分类' }]}
              >
                <Select options={reasonCategories} placeholder="请选择" />
              </Form.Item>
              <Form.Item label="详细原因" name="reason">
                <Input.TextArea rows={3} placeholder="请输入具体原因说明" />
              </Form.Item>
              <Form.Item label="备注" name="remark">
                <Input.TextArea rows={2} placeholder="其他备注信息" />
              </Form.Item>
            </Form>
          </div>
        )}
      </Modal>

      <Modal
        title="添加司机签认"
        open={signoffModalVisible}
        onOk={handleSubmitSignoff}
        onCancel={() => setSignoffModalVisible(false)}
        destroyOnClose
      >
        <Form form={signoffForm} layout="vertical">
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item label="司机姓名" name="driver" rules={[{ required: true }]}>
                <Input placeholder="请输入司机姓名" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="车牌号" name="vehicle_no" rules={[{ required: true }]}>
                <Input placeholder="如：鲁B12345" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="货物重量(吨)" name="cargo_weight">
                <InputNumber min={0} step={0.01} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="签认日期" name="sign_date">
                <DatePicker showTime style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={24}>
              <Form.Item label="备注" name="remark">
                <Input.TextArea rows={2} />
              </Form.Item>
            </Col>
          </Row>
        </Form>
      </Modal>

      <Modal
        title="交接单预览"
        open={summaryModalVisible}
        onCancel={() => setSummaryModalVisible(false)}
        width={1000}
        footer={
          <Space>
            <Button icon={<PrinterOutlined />} onClick={handlePrintHandover}>
              打印交接单
            </Button>
            <Button icon={<PrinterOutlined />} onClick={handlePrintSignoff}>
              打印签认页
            </Button>
          </Space>
        }
      >
        <div style={{ padding: 20, background: '#f5f5f5', borderRadius: 8 }}>
          <div
            style={{
              background: 'white',
              padding: 40,
              minHeight: 600,
              border: '1px solid #ddd',
            }}
          >
            <div style={{ fontSize: 28, fontWeight: 'bold', textAlign: 'center', marginBottom: 10 }}>
              散货码头货物交接单
            </div>
            <div style={{ textAlign: 'center', color: '#666', marginBottom: 24 }}>
              单据编号：{handover?.order_no} &nbsp;&nbsp; 开具日期：{handover?.issue_date}
            </div>

            <Divider />

            <Row gutter={[16, 8]} style={{ marginBottom: 20 }}>
              <Col span={8}>
                <strong>航次号：</strong>
                {currentVoyage.voyage_no}
              </Col>
              <Col span={8}>
                <strong>船名：</strong>
                {currentVoyage.vessel_name}
              </Col>
              <Col span={8}>
                <strong>货种：</strong>
                {currentVoyage.cargo_type || '-'}
              </Col>
              <Col span={8}>
                <strong>起运港：</strong>
                {currentVoyage.departure_port || '-'}
              </Col>
              <Col span={8}>
                <strong>到达港：</strong>
                {currentVoyage.arrival_port || '-'}
              </Col>
              <Col span={8}>
                <strong>到港日期：</strong>
                {currentVoyage.arrival_date || '-'}
              </Col>
            </Row>

            <Table
              size="small"
              columns={diffColumns.filter((c) => c.key !== 'action')}
              dataSource={differences}
              rowKey="id"
              pagination={false}
            />

            <Divider />

            <Row gutter={16} style={{ marginTop: 20 }}>
              <Col span={8}>
                <Card size="small">
                  <Statistic
                    title="舱单总重量"
                    value={handover?.total_manifest_weight.toFixed(2)}
                    suffix="吨"
                  />
                </Card>
              </Col>
              <Col span={8}>
                <Card size="small">
                  <Statistic
                    title="实际总重量"
                    value={handover?.total_actual_weight.toFixed(2)}
                    suffix="吨"
                  />
                </Card>
              </Col>
              <Col span={8}>
                <Card size="small">
                  <Statistic
                    title="装卸差额"
                    value={handover?.total_difference.toFixed(2)}
                    suffix="吨"
                    valueStyle={{
                      color: (handover?.total_difference || 0) < 0 ? '#ff4d4f' : '#52c41a',
                    }}
                  />
                </Card>
              </Col>
            </Row>
          </div>
        </div>
      </Modal>
    </div>
  )
}

export default DifferenceConfirm
