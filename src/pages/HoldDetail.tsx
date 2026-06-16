import { useState, useEffect } from 'react'
import {
  Card,
  Row,
  Col,
  Statistic,
  Tabs,
  Table,
  Button,
  Modal,
  Form,
  Input,
  InputNumber,
  message,
  Empty,
  Progress,
  Tag,
  Space,
  Divider,
  Descriptions,
} from 'antd'
import { EditOutlined, ReloadOutlined, DatabaseOutlined } from '@ant-design/icons'
import { useAppStore } from '../store'
import { api } from '../utils/api'
import type { Hold, CargoItem, Voyage } from '../types'

function HoldDetail() {
  const { currentVoyage, setCurrentVoyage, currentHold, setCurrentHold } = useAppStore()
  const [loading, setLoading] = useState(false)
  const [holds, setHolds] = useState<Hold[]>([])
  const [cargoItems, setCargoItems] = useState<CargoItem[]>([])
  const [editModalVisible, setEditModalVisible] = useState(false)
  const [editCargoModalVisible, setEditCargoModalVisible] = useState(false)
  const [editHold, setEditHold] = useState<Hold | null>(null)
  const [editCargo, setEditCargo] = useState<CargoItem | null>(null)
  const [holdForm] = Form.useForm()
  const [cargoForm] = Form.useForm()

  const fetchHolds = async () => {
    if (!currentVoyage) return
    setLoading(true)
    try {
      const data = await api.hold.list(currentVoyage.id)
      setHolds(data)
      if (!currentHold && data.length > 0) {
        setCurrentHold(data[0])
      }
    } catch (e: any) {
      message.error('加载失败：' + e.message)
    } finally {
      setLoading(false)
    }
  }

  const fetchCargoItems = async (holdId: string) => {
    try {
      const data = await api.cargoItem.list(holdId)
      setCargoItems(data)
    } catch (e: any) {
      message.error('加载货物失败：' + e.message)
    }
  }

  useEffect(() => {
    if (currentVoyage) {
      fetchHolds()
    }
  }, [currentVoyage])

  useEffect(() => {
    if (currentHold) {
      fetchCargoItems(currentHold.id)
    }
  }, [currentHold])

  const refreshVoyage = async () => {
    if (currentVoyage) {
      const fullData = await api.voyage.get(currentVoyage.id)
      setCurrentVoyage(fullData)
      fetchHolds()
    }
  }

  if (!currentVoyage) {
    return (
      <div style={{ textAlign: 'center', padding: 100 }}>
        <Empty description="请先在航次列表中选择一个航次" />
      </div>
    )
  }

  const voyage: Voyage = currentVoyage

  const totalManifest = holds.reduce((sum, h) => sum + (h.manifest_weight || 0), 0)
  const totalActual = holds.reduce((sum, h) => sum + (h.actual_weight || 0), 0)
  const progressPercent = totalManifest > 0 ? (totalActual / totalManifest) * 100 : 0

  const handleSelectHold = (hold: Hold) => {
    setCurrentHold(hold)
  }

  const handleEditHold = (hold: Hold) => {
    setEditHold(hold)
    holdForm.setFieldsValue({
      hold_name: hold.hold_name,
      cargo_type: hold.cargo_type,
      actual_weight: hold.actual_weight,
      remark: hold.remark,
    })
    setEditModalVisible(true)
  }

  const handleSaveHold = async () => {
    if (!editHold) return
    try {
      const values = await holdForm.validateFields()
      await api.hold.update(editHold.id, values)
      message.success('保存成功')
      setEditModalVisible(false)
      refreshVoyage()
    } catch (e: any) {
      if (e.errorFields) return
      message.error('保存失败：' + e.message)
    }
  }

  const handleEditCargo = (item: CargoItem) => {
    setEditCargo(item)
    cargoForm.setFieldsValue({
      cargo_name: item.cargo_name,
      cargo_type: item.cargo_type,
      batch_no: item.batch_no,
      specification: item.specification,
      actual_weight: item.actual_weight,
      unit: item.unit,
      remark: item.remark,
    })
    setEditCargoModalVisible(true)
  }

  const handleSaveCargo = async () => {
    if (!editCargo) return
    try {
      const values = await cargoForm.validateFields()
      await api.cargoItem.update(editCargo.id, values)
      message.success('保存成功')
      setEditCargoModalVisible(false)
      refreshVoyage()
      fetchCargoItems(currentHold!.id)
    } catch (e: any) {
      if (e.errorFields) return
      message.error('保存失败：' + e.message)
    }
  }

  const cargoColumns = [
    {
      title: '货名',
      dataIndex: 'cargo_name',
      key: 'cargo_name',
    },
    {
      title: '货种',
      dataIndex: 'cargo_type',
      key: 'cargo_type',
    },
    {
      title: '批号',
      dataIndex: 'batch_no',
      key: 'batch_no',
    },
    {
      title: '规格',
      dataIndex: 'specification',
      key: 'specification',
    },
    {
      title: '舱单吨数',
      dataIndex: 'manifest_weight',
      key: 'manifest_weight',
      render: (v: number) => <span>{v?.toFixed(2)} 吨</span>,
    },
    {
      title: '实际吨数',
      dataIndex: 'actual_weight',
      key: 'actual_weight',
      render: (v: number) => <InputNumber value={v} />,
    },
    {
      title: '差额',
      key: 'difference',
      render: (_: any, record: CargoItem) => {
        const diff = (record.actual_weight || 0) - (record.manifest_weight || 0)
        return (
          <span className={diff < 0 ? 'difference-shortage' : diff > 0 ? 'difference-overflow' : ''}>
            {diff.toFixed(2)} 吨
          </span>
        )
      },
    },
    {
      title: '单位',
      dataIndex: 'unit',
      key: 'unit',
    },
    {
      title: '备注',
      dataIndex: 'remark',
      key: 'remark',
    },
    {
      title: '操作',
      key: 'action',
      render: (_: any, record: CargoItem) => (
        <Button size="small" icon={<EditOutlined />} onClick={() => handleEditCargo(record)}>
          编辑
        </Button>
      ),
    },
  ]

  const statusColor = (status: string) => {
    switch (status) {
      case 'completed':
        return '#52c41a'
      case 'in_progress':
        return '#1890ff'
      default:
        return '#fa8c16'
    }
  }

  const statusText = (status: string) => {
    switch (status) {
      case 'completed':
        return '已完成'
      case 'in_progress':
        return '作业中'
      default:
        return '待作业'
    }
  }

  return (
    <div>
      <Card style={{ marginBottom: 16 }}>
        <Row gutter={[16, 16]} align="middle">
          <Col span={6}>
            <Descriptions title="航次信息" size="small" column={1}>
              <Descriptions.Item label="航次号">{voyage.voyage_no}</Descriptions.Item>
              <Descriptions.Item label="船名">{voyage.vessel_name}</Descriptions.Item>
            </Descriptions>
          </Col>
          <Col span={6}>
            <Statistic title="舱位数量" value={holds.length} prefix={<DatabaseOutlined />} />
          </Col>
          <Col span={6}>
            <Statistic
              title="舱单总吨"
              value={parseFloat(totalManifest.toFixed(2))}
              suffix="吨"
              valueStyle={{ color: '#fa8c16' }}
            />
          </Col>
          <Col span={6}>
            <Statistic
              title="实际总吨"
              value={parseFloat(totalActual.toFixed(2))}
              suffix="吨"
              valueStyle={{ color: '#52c41a' }}
            />
          </Col>
        </Row>
        <Divider style={{ margin: '12px 0' }} />
        <Row align="middle">
          <Col flex="auto">
            <Progress
              percent={parseFloat(progressPercent.toFixed(1))}
              strokeColor={{ from: '#108ee9', to: '#87d068' }}
            />
          </Col>
          <Col>
            <Button icon={<ReloadOutlined />} onClick={refreshVoyage}>
              刷新
            </Button>
          </Col>
        </Row>
      </Card>

      <Card title="舱位图" style={{ marginBottom: 16 }}>
        {holds.length === 0 ? (
          <Empty description="该航次暂无舱位信息，请先导入舱单" />
        ) : (
          <div className="hold-grid">
            {holds.map((hold) => {
              const percent = hold.manifest_weight > 0 ? (hold.actual_weight / hold.manifest_weight) * 100 : 0
              const isActive = currentHold?.id === hold.id
              return (
                <Card
                  key={hold.id}
                  className={`hold-card ${isActive ? 'active' : ''}`}
                  onClick={() => handleSelectHold(hold)}
                  hoverable
                  actions={[
                    <EditOutlined
                      key="edit"
                      onClick={(e) => {
                        e.stopPropagation()
                        handleEditHold(hold)
                      }}
                    />,
                  ]}
                >
                  <Space direction="vertical" style={{ width: '100%' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: 16, fontWeight: 'bold' }}>
                        {hold.hold_name || `舱位 ${hold.hold_no}`}
                      </span>
                      <Tag color={statusColor(hold.status)}>{statusText(hold.status)}</Tag>
                    </div>
                    {hold.cargo_type && <div style={{ color: '#666' }}>{hold.cargo_type}</div>}
                    <Progress percent={parseFloat(percent.toFixed(1))} size="small" />
                    <Row gutter={8}>
                      <Col span={12}>
                        <div style={{ fontSize: 12, color: '#999' }}>舱单</div>
                        <div style={{ fontWeight: 600 }}>{hold.manifest_weight.toFixed(2)}吨</div>
                      </Col>
                      <Col span={12}>
                        <div style={{ fontSize: 12, color: '#999' }}>实际</div>
                        <div
                          style={{
                            fontWeight: 600,
                            color: hold.difference < 0 ? '#ff4d4f' : '#52c41a',
                          }}
                        >
                          {hold.actual_weight.toFixed(2)}吨
                        </div>
                      </Col>
                    </Row>
                    {hold.difference !== 0 && (
                      <div className={hold.difference < 0 ? 'difference-shortage' : 'difference-overflow'}>
                        差额: {hold.difference.toFixed(2)}吨
                      </div>
                    )}
                  </Space>
                </Card>
              )
            })}
          </div>
        )}
      </Card>

      {currentHold && (
        <Card title={`${currentHold.hold_name || '舱位 ' + currentHold.hold_no} - 货物明细`}>
          <Tabs
            defaultActiveKey="cargo"
            items={[
              {
                key: 'cargo',
                label: '货物列表',
                children: (
                  <Table
                    loading={loading}
                    columns={cargoColumns}
                    dataSource={cargoItems}
                    rowKey="id"
                    pagination={false}
                    size="middle"
                    summary={(pageData) => {
                      let manifestSum = 0
                      let actualSum = 0
                      pageData.forEach((item) => {
                        manifestSum += item.manifest_weight || 0
                        actualSum += item.actual_weight || 0
                      })
                      const diff = actualSum - manifestSum
                      return (
                        <Table.Summary fixed>
                          <Table.Summary.Row>
                            <Table.Summary.Cell index={0} colSpan={4}>
                              <strong>合计</strong>
                            </Table.Summary.Cell>
                            <Table.Summary.Cell index={4}>
                              <strong>{manifestSum.toFixed(2)} 吨</strong>
                            </Table.Summary.Cell>
                            <Table.Summary.Cell index={5}>
                              <strong>{actualSum.toFixed(2)} 吨</strong>
                            </Table.Summary.Cell>
                            <Table.Summary.Cell index={6}>
                              <strong className={diff < 0 ? 'difference-shortage' : diff > 0 ? 'difference-overflow' : ''}>
                                {diff.toFixed(2)} 吨
                              </strong>
                            </Table.Summary.Cell>
                            <Table.Summary.Cell index={7} colSpan={3} />
                          </Table.Summary.Row>
                        </Table.Summary>
                      )
                    }}
                  />
                ),
              },
              {
                key: 'info',
                label: '舱位信息',
                children: (
                  <Descriptions column={2} bordered>
                    <Descriptions.Item label="舱号">{currentHold.hold_no}</Descriptions.Item>
                    <Descriptions.Item label="舱名">{currentHold.hold_name || '-'}</Descriptions.Item>
                    <Descriptions.Item label="货种">{currentHold.cargo_type || '-'}</Descriptions.Item>
                    <Descriptions.Item label="状态">{statusText(currentHold.status)}</Descriptions.Item>
                    <Descriptions.Item label="舱单吨数">{currentHold.manifest_weight.toFixed(2)} 吨</Descriptions.Item>
                    <Descriptions.Item label="实际吨数">{currentHold.actual_weight.toFixed(2)} 吨</Descriptions.Item>
                    <Descriptions.Item label="差额">
                      <span
                        className={
                          currentHold.difference < 0
                            ? 'difference-shortage'
                            : currentHold.difference > 0
                            ? 'difference-overflow'
                            : ''
                        }
                      >
                        {currentHold.difference.toFixed(2)} 吨
                      </span>
                    </Descriptions.Item>
                    <Descriptions.Item label="备注">{currentHold.remark || '-'}</Descriptions.Item>
                  </Descriptions>
                ),
              },
            ]}
          />
        </Card>
      )}

      <Modal
        title="编辑舱位"
        open={editModalVisible}
        onOk={handleSaveHold}
        onCancel={() => setEditModalVisible(false)}
        destroyOnClose
      >
        <Form form={holdForm} layout="vertical">
          <Form.Item label="舱名" name="hold_name">
            <Input placeholder="请输入舱名" />
          </Form.Item>
          <Form.Item label="货种" name="cargo_type">
            <Input placeholder="请输入货种" />
          </Form.Item>
          <Form.Item label="实际吨数" name="actual_weight">
            <InputNumber style={{ width: '100%' }} min={0} step={0.01} placeholder="请输入实际吨数" />
          </Form.Item>
          <Form.Item label="备注" name="remark">
            <Input.TextArea rows={3} placeholder="请输入备注" />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="编辑货物"
        open={editCargoModalVisible}
        onOk={handleSaveCargo}
        onCancel={() => setEditCargoModalVisible(false)}
        destroyOnClose
        width={600}
      >
        <Form form={cargoForm} layout="vertical">
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item
                label="货名"
                name="cargo_name"
                rules={[{ required: true, message: '请输入货名' }]}
              >
                <Input placeholder="请输入货名" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="货种" name="cargo_type">
                <Input placeholder="请输入货种" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="批号" name="batch_no">
                <Input placeholder="请输入批号" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="规格" name="specification">
                <Input placeholder="请输入规格" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="实际吨数" name="actual_weight">
                <InputNumber style={{ width: '100%' }} min={0} step={0.01} placeholder="请输入实际吨数" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="单位" name="unit">
                <Input placeholder="吨" />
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
    </div>
  )
}

export default HoldDetail
