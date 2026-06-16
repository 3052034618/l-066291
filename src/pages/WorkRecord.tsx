import { useState, useEffect, useRef } from 'react'
import {
  Card,
  Tabs,
  Table,
  Button,
  Modal,
  Form,
  Input,
  InputNumber,
  Select,
  DatePicker,
  message,
  Empty,
  Row,
  Col,
  Space,
  Tag,
  Popconfirm,
  Upload,
  List,
  Image,
  Descriptions,
  Statistic,
} from 'antd'
import {
  PlayCircleOutlined,
  CloseCircleOutlined,
  PlusOutlined,
  CameraOutlined,
  UploadOutlined,
  DeleteOutlined,
  ReloadOutlined,
} from '@ant-design/icons'
import { useAppStore } from '../store'
import { api } from '../utils/api'
import type { WorkSession, GrabRecord, WeighbridgeRecord, ExceptionPhoto, Hold } from '../types'
import dayjs from 'dayjs'
import type { UploadFile, UploadProps } from 'antd'

const { RangePicker } = DatePicker

function WorkRecord() {
  const { currentVoyage, currentHold } = useAppStore()
  const [loading, setLoading] = useState(false)
  const [holds, setHolds] = useState<Hold[]>([])

  const [sessions, setSessions] = useState<WorkSession[]>([])
  const [activeSession, setActiveSession] = useState<WorkSession | null>(null)
  const [sessionModalVisible, setSessionModalVisible] = useState(false)
  const [sessionForm] = Form.useForm()

  const [grabRecords, setGrabRecords] = useState<GrabRecord[]>([])
  const [grabModalVisible, setGrabModalVisible] = useState(false)
  const [grabForm] = Form.useForm()

  const [weighbridgeRecords, setWeighbridgeRecords] = useState<WeighbridgeRecord[]>([])
  const [weighbridgeModalVisible, setWeighbridgeModalVisible] = useState(false)
  const [weighbridgeForm] = Form.useForm()

  const [photos, setPhotos] = useState<ExceptionPhoto[]>([])
  const [photoModalVisible, setPhotoModalVisible] = useState(false)
  const [photoForm] = Form.useForm()
  const [photoFiles, setPhotoFiles] = useState<UploadFile[]>([])
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [cameraActive, setCameraActive] = useState(false)
  const [capturedPhoto, setCapturedPhoto] = useState<string | null>(null)

  const fetchHolds = async () => {
    if (!currentVoyage) return
    const data = await api.hold.list(currentVoyage.id)
    setHolds(data)
  }

  const fetchSessions = async () => {
    if (!currentVoyage) return
    setLoading(true)
    try {
      const data = await api.workSession.list(currentVoyage.id, currentHold?.id)
      setSessions(data)
      const active = data.find((s: WorkSession) => s.status === 'active')
      setActiveSession(active || null)
    } catch (e: any) {
      message.error('加载作业班次失败：' + e.message)
    } finally {
      setLoading(false)
    }
  }

  const fetchGrabRecords = async () => {
    if (!currentVoyage) return
    try {
      const data = await api.grabRecord.list(currentVoyage.id, currentHold?.id)
      setGrabRecords(data)
    } catch (e: any) {
      message.error('加载抓斗记录失败：' + e.message)
    }
  }

  const fetchWeighbridgeRecords = async () => {
    if (!currentVoyage) return
    try {
      const data = await api.weighbridge.list(currentVoyage.id, currentHold?.id)
      setWeighbridgeRecords(data)
    } catch (e: any) {
      message.error('加载过磅记录失败：' + e.message)
    }
  }

  const fetchPhotos = async () => {
    if (!currentVoyage) return
    try {
      const data = await api.photo.list(currentVoyage.id)
      setPhotos(data)
    } catch (e: any) {
      message.error('加载照片失败：' + e.message)
    }
  }

  useEffect(() => {
    if (currentVoyage) {
      fetchHolds()
      fetchSessions()
      fetchGrabRecords()
      fetchWeighbridgeRecords()
      fetchPhotos()
    }
  }, [currentVoyage, currentHold])

  const refreshAll = () => {
    fetchSessions()
    fetchGrabRecords()
    fetchWeighbridgeRecords()
    fetchPhotos()
  }

  if (!currentVoyage) {
    return (
      <div style={{ textAlign: 'center', padding: 100 }}>
        <Empty description="请先在航次列表中选择一个航次" />
      </div>
    )
  }

  const holdOptions = holds.map((h) => ({
    value: h.id,
    label: h.hold_name || `舱位 ${h.hold_no}`,
  }))

  const handleStartSession = () => {
    sessionForm.resetFields()
    sessionForm.setFieldsValue({
      start_time: dayjs(),
      session_type: 'unloading',
      hold_id: currentHold?.id,
    })
    setSessionModalVisible(true)
  }

  const handleSubmitSession = async () => {
    try {
      const values = await sessionForm.validateFields()
      values.voyage_id = currentVoyage.id
      values.start_time = values.start_time.format('YYYY-MM-DD HH:mm:ss')
      await api.workSession.create(values)
      message.success('开工登记成功')
      setSessionModalVisible(false)
      fetchSessions()
    } catch (e: any) {
      if (e.errorFields) return
      message.error('登记失败：' + e.message)
    }
  }

  const handleEndSession = async (session: WorkSession) => {
    try {
      await api.workSession.end(session.id, dayjs().format('YYYY-MM-DD HH:mm:ss'))
      message.success('停工登记成功')
      fetchSessions()
    } catch (e: any) {
      message.error('登记失败：' + e.message)
    }
  }

  const handleAddGrab = () => {
    grabForm.resetFields()
    grabForm.setFieldsValue({
      start_time: dayjs(),
      end_time: dayjs(),
      hold_id: currentHold?.id,
      session_id: activeSession?.id,
    })
    setGrabModalVisible(true)
  }

  const handleSubmitGrab = async () => {
    try {
      const values = await grabForm.validateFields()
      values.voyage_id = currentVoyage.id
      values.start_time = values.start_time?.format('YYYY-MM-DD HH:mm:ss')
      values.end_time = values.end_time?.format('YYYY-MM-DD HH:mm:ss')
      await api.grabRecord.create(values)
      message.success('抓斗记录添加成功')
      setGrabModalVisible(false)
      fetchGrabRecords()
    } catch (e: any) {
      if (e.errorFields) return
      message.error('保存失败：' + e.message)
    }
  }

  const handleAddWeighbridge = () => {
    weighbridgeForm.resetFields()
    weighbridgeForm.setFieldsValue({
      weigh_time: dayjs(),
      hold_id: currentHold?.id,
    })
    setWeighbridgeModalVisible(true)
  }

  const handleSubmitWeighbridge = async () => {
    try {
      const values = await weighbridgeForm.validateFields()
      values.voyage_id = currentVoyage.id
      values.weigh_time = values.weigh_time?.format('YYYY-MM-DD HH:mm:ss')
      await api.weighbridge.create(values)
      message.success('过磅记录添加成功')
      setWeighbridgeModalVisible(false)
      fetchWeighbridgeRecords()
    } catch (e: any) {
      if (e.errorFields) return
      message.error('保存失败：' + e.message)
    }
  }

  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true })
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        videoRef.current.play()
      }
      setCameraActive(true)
    } catch (e: any) {
      message.error('无法访问摄像头：' + e.message)
    }
  }

  const stopCamera = () => {
    if (videoRef.current && videoRef.current.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream
      stream.getTracks().forEach((track) => track.stop())
    }
    setCameraActive(false)
    setCapturedPhoto(null)
  }

  const capturePhoto = () => {
    if (videoRef.current && canvasRef.current) {
      const canvas = canvasRef.current
      const video = videoRef.current
      canvas.width = video.videoWidth
      canvas.height = video.videoHeight
      const ctx = canvas.getContext('2d')
      if (ctx) {
        ctx.drawImage(video, 0, 0)
        const dataUrl = canvas.toDataURL('image/jpeg', 0.9)
        setCapturedPhoto(dataUrl)
      }
    }
  }

  const handleUploadProps: UploadProps = {
    fileList: photoFiles,
    onChange: ({ fileList }) => setPhotoFiles(fileList),
    multiple: true,
    beforeUpload: () => false,
    accept: 'image/*',
  }

  const handleOpenPhotoModal = () => {
    setPhotoFiles([])
    setCapturedPhoto(null)
    photoForm.resetFields()
    photoForm.setFieldsValue({
      hold_id: currentHold?.id,
      exception_type: 'damage',
    })
    setPhotoModalVisible(true)
  }

  const handleSubmitPhotos = async () => {
    try {
      const values = await photoForm.validateFields()
      const uploads: Promise<any>[] = []

      if (capturedPhoto) {
        const base64Data = capturedPhoto.split(',')[1]
        uploads.push(
          api.photo.add({
            voyage_id: currentVoyage.id,
            hold_id: values.hold_id,
            photo_path: `camera_${Date.now()}.jpg`,
            photo_data: base64Data,
            description: values.description,
            exception_type: values.exception_type,
          })
        )
      }

      for (const file of photoFiles) {
        if (file.originFileObj) {
          const reader = new FileReader()
          const promise = new Promise((resolve) => {
            reader.onload = async () => {
              const base64Data = (reader.result as string).split(',')[1]
              await api.photo.add({
                voyage_id: currentVoyage.id,
                hold_id: values.hold_id,
                photo_path: file.name,
                photo_data: base64Data,
                description: values.description,
                exception_type: values.exception_type,
              })
              resolve(true)
            }
          })
          reader.readAsDataURL(file.originFileObj)
          uploads.push(promise)
        }
      }

      await Promise.all(uploads)
      message.success('照片上传成功')
      setPhotoModalVisible(false)
      stopCamera()
      fetchPhotos()
    } catch (e: any) {
      if (e.errorFields) return
      message.error('上传失败：' + e.message)
    }
  }

  const sessionColumns = [
    {
      title: '类型',
      dataIndex: 'session_type',
      key: 'session_type',
      render: (t: string) => (t === 'loading' ? '装货' : t === 'unloading' ? '卸货' : '检查'),
    },
    { title: '舱位', dataIndex: 'hold_id', key: 'hold_id', render: (id: string) => holds.find((h) => h.id === id)?.hold_name || '-' },
    { title: '班次', dataIndex: 'shift', key: 'shift' },
    { title: '操作员', dataIndex: 'operator', key: 'operator' },
    { title: '天气', dataIndex: 'weather', key: 'weather' },
    { title: '开工时间', dataIndex: 'start_time', key: 'start_time' },
    { title: '停工时间', dataIndex: 'end_time', key: 'end_time' },
    {
      title: '时长(分钟)',
      dataIndex: 'duration',
      key: 'duration',
      render: (v: number) => v?.toFixed(0) || '-',
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      render: (s: string) => (s === 'active' ? <Tag color="blue">作业中</Tag> : <Tag color="green">已完成</Tag>),
    },
    { title: '备注', dataIndex: 'remark', key: 'remark' },
    {
      title: '操作',
      key: 'action',
      render: (_: any, record: WorkSession) =>
        record.status === 'active' ? (
          <Button size="small" danger icon={<CloseCircleOutlined />} onClick={() => handleEndSession(record)}>
            停工
          </Button>
        ) : null,
    },
  ]

  const grabColumns = [
    { title: '抓斗号', dataIndex: 'grab_no', key: 'grab_no' },
    { title: '抓斗类型', dataIndex: 'grab_type', key: 'grab_type' },
    { title: '舱位', dataIndex: 'hold_id', key: 'hold_id', render: (id: string) => holds.find((h) => h.id === id)?.hold_name || '-' },
    { title: '开始时间', dataIndex: 'start_time', key: 'start_time' },
    { title: '结束时间', dataIndex: 'end_time', key: 'end_time' },
    { title: '作业次数', dataIndex: 'grab_count', key: 'grab_count' },
    { title: '货物吨数', dataIndex: 'cargo_weight', key: 'cargo_weight', render: (v: number) => `${v?.toFixed(2)} 吨` },
    { title: '操作员', dataIndex: 'operator', key: 'operator' },
    { title: '备注', dataIndex: 'remark', key: 'remark' },
  ]

  const weighbridgeColumns = [
    { title: '过磅单号', dataIndex: 'ticket_no', key: 'ticket_no' },
    { title: '车牌号', dataIndex: 'vehicle_no', key: 'vehicle_no' },
    { title: '司机', dataIndex: 'driver', key: 'driver' },
    { title: '舱位', dataIndex: 'hold_id', key: 'hold_id', render: (id: string) => holds.find((h) => h.id === id)?.hold_name || '-' },
    { title: '毛重(吨)', dataIndex: 'gross_weight', key: 'gross_weight', render: (v: number) => v?.toFixed(2) },
    { title: '皮重(吨)', dataIndex: 'tare_weight', key: 'tare_weight', render: (v: number) => v?.toFixed(2) },
    {
      title: '净重(吨)',
      dataIndex: 'net_weight',
      key: 'net_weight',
      render: (v: number) => <strong>{v?.toFixed(2)}</strong>,
    },
    { title: '过磅时间', dataIndex: 'weigh_time', key: 'weigh_time' },
    { title: '操作员', dataIndex: 'operator', key: 'operator' },
    { title: '备注', dataIndex: 'remark', key: 'remark' },
  ]

  return (
    <div>
      <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
        <Col span={6}>
          <Card>
            <Statistic
              title="作业中"
              value={activeSession ? 1 : 0}
              valueStyle={{ color: activeSession ? '#1890ff' : '#999' }}
              prefix={activeSession ? <PlayCircleOutlined /> : <CloseCircleOutlined />}
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic title="抓斗总次数" value={grabRecords.reduce((s, r) => s + (r.grab_count || 0), 0)} />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic
              title="抓斗总吨数"
              value={parseFloat(grabRecords.reduce((s, r) => s + (r.cargo_weight || 0), 0).toFixed(2))}
              suffix="吨"
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card>
            <Statistic
              title="过磅总吨数"
              value={parseFloat(weighbridgeRecords.reduce((s, r) => s + (r.net_weight || 0), 0).toFixed(2))}
              suffix="吨"
              valueStyle={{ color: '#52c41a' }}
            />
          </Card>
        </Col>
      </Row>

      {activeSession && (
        <Card style={{ marginBottom: 16, borderColor: '#1890ff', borderWidth: 2 }}>
          <Row align="middle" justify="space-between">
            <Col>
              <Descriptions size="small" column={3}>
                <Descriptions.Item label="当前作业类型">
                  {activeSession.session_type === 'loading' ? '装货' : '卸货'}
                </Descriptions.Item>
                <Descriptions.Item label="舱位">
                  {holds.find((h) => h.id === activeSession.hold_id)?.hold_name || '-'}
                </Descriptions.Item>
                <Descriptions.Item label="开始时间">{activeSession.start_time}</Descriptions.Item>
                <Descriptions.Item label="操作员">{activeSession.operator || '-'}</Descriptions.Item>
                <Descriptions.Item label="班次">{activeSession.shift || '-'}</Descriptions.Item>
              </Descriptions>
            </Col>
            <Col>
              <Popconfirm title="确定停工？" onConfirm={() => handleEndSession(activeSession)}>
                <Button type="primary" danger icon={<CloseCircleOutlined />}>
                  登记停工
                </Button>
              </Popconfirm>
            </Col>
          </Row>
        </Card>
      )}

      <Card
        title="作业记录"
        extra={
          <Space>
            <Button icon={<ReloadOutlined />} onClick={refreshAll}>
              刷新
            </Button>
            {!activeSession && (
              <Button type="primary" icon={<PlayCircleOutlined />} onClick={handleStartSession}>
                登记开工
              </Button>
            )}
            <Button icon={<PlusOutlined />} onClick={handleAddGrab}>
              抓斗记录
            </Button>
            <Button type="primary" icon={<PlusOutlined />} onClick={handleAddWeighbridge}>
              过磅录入
            </Button>
            <Button icon={<CameraOutlined />} onClick={handleOpenPhotoModal}>
              拍照/上传
            </Button>
          </Space>
        }
      >
        <Tabs
          defaultActiveKey="weighbridge"
          items={[
            {
              key: 'weighbridge',
              label: `过磅记录 (${weighbridgeRecords.length})`,
              children: (
                <Table
                  loading={loading}
                  columns={weighbridgeColumns}
                  dataSource={weighbridgeRecords}
                  rowKey="id"
                  size="middle"
                  pagination={{ pageSize: 10, showSizeChanger: true }}
                  summary={(pageData) => {
                    let gross = 0
                    let tare = 0
                    let net = 0
                    pageData.forEach((r) => {
                      gross += r.gross_weight || 0
                      tare += r.tare_weight || 0
                      net += r.net_weight || 0
                    })
                    return (
                      <Table.Summary fixed>
                        <Table.Summary.Row>
                          <Table.Summary.Cell index={0} colSpan={4}>
                            <strong>本页合计</strong>
                          </Table.Summary.Cell>
                          <Table.Summary.Cell index={4}>
                            <strong>{gross.toFixed(2)}</strong>
                          </Table.Summary.Cell>
                          <Table.Summary.Cell index={5}>
                            <strong>{tare.toFixed(2)}</strong>
                          </Table.Summary.Cell>
                          <Table.Summary.Cell index={6}>
                            <strong style={{ color: '#52c41a' }}>{net.toFixed(2)}</strong>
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
              key: 'grab',
              label: `抓斗记录 (${grabRecords.length})`,
              children: (
                <Table
                  loading={loading}
                  columns={grabColumns}
                  dataSource={grabRecords}
                  rowKey="id"
                  size="middle"
                  pagination={{ pageSize: 10, showSizeChanger: true }}
                />
              ),
            },
            {
              key: 'session',
              label: `作业班次 (${sessions.length})`,
              children: (
                <Table
                  loading={loading}
                  columns={sessionColumns}
                  dataSource={sessions}
                  rowKey="id"
                  size="middle"
                  pagination={{ pageSize: 10, showSizeChanger: true }}
                />
              ),
            },
            {
              key: 'photo',
              label: `异常照片 (${photos.length})`,
              children: (
                <List
                  grid={{ gutter: 16, xs: 1, sm: 2, md: 3, lg: 4, xl: 6 }}
                  dataSource={photos}
                  locale={{ emptyText: '暂无照片' }}
                  renderItem={(item) => (
                    <List.Item>
                      <Card
                        hoverable
                        cover={
                          <div
                            style={{
                              height: 150,
                              background: '#f5f5f5',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              overflow: 'hidden',
                            }}
                          >
                            {item.photo_data ? (
                              <Image
                                width="100%"
                                height={150}
                                style={{ objectFit: 'cover' }}
                                src={`data:image/jpeg;base64,${item.photo_data}`}
                              />
                            ) : (
                              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="无图片" />
                            )}
                          </div>
                        }
                      >
                        <Card.Meta
                          title={item.exception_type || '异常'}
                          description={item.description || item.created_at}
                        />
                      </Card>
                    </List.Item>
                  )}
                />
              ),
            },
          ]}
        />
      </Card>

      <Modal
        title="登记开工"
        open={sessionModalVisible}
        onOk={handleSubmitSession}
        onCancel={() => setSessionModalVisible(false)}
        destroyOnClose
      >
        <Form form={sessionForm} layout="vertical">
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item
                label="作业类型"
                name="session_type"
                rules={[{ required: true, message: '请选择作业类型' }]}
              >
                <Select
                  options={[
                    { value: 'loading', label: '装货' },
                    { value: 'unloading', label: '卸货' },
                    { value: 'inspection', label: '检查' },
                  ]}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="舱位" name="hold_id">
                <Select options={holdOptions} placeholder="选择舱位" allowClear />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="开工时间" name="start_time" rules={[{ required: true }]}>
                <DatePicker showTime style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="班次" name="shift">
                <Select
                  options={[
                    { value: '早班', label: '早班' },
                    { value: '中班', label: '中班' },
                    { value: '晚班', label: '晚班' },
                  ]}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="操作员" name="operator">
                <Input placeholder="请输入操作员姓名" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="天气" name="weather">
                <Select
                  options={[
                    { value: '晴', label: '晴' },
                    { value: '多云', label: '多云' },
                    { value: '阴', label: '阴' },
                    { value: '小雨', label: '小雨' },
                    { value: '大雨', label: '大雨' },
                    { value: '雾', label: '雾' },
                  ]}
                />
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
        title="添加抓斗记录"
        open={grabModalVisible}
        onOk={handleSubmitGrab}
        onCancel={() => setGrabModalVisible(false)}
        destroyOnClose
      >
        <Form form={grabForm} layout="vertical">
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item label="舱位" name="hold_id" rules={[{ required: true }]}>
                <Select options={holdOptions} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="关联班次" name="session_id">
                <Select
                  options={sessions
                    .filter((s) => s.status === 'active')
                    .map((s) => ({ value: s.id, label: `${s.session_type} - ${s.start_time}` }))}
                  allowClear
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="抓斗号" name="grab_no">
                <Input placeholder="如：1号" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="抓斗类型" name="grab_type">
                <Input placeholder="如：双瓣" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="开始时间" name="start_time">
                <DatePicker showTime style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="结束时间" name="end_time">
                <DatePicker showTime style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="作业次数" name="grab_count">
                <InputNumber min={0} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="货物吨数(吨)" name="cargo_weight">
                <InputNumber min={0} step={0.01} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="操作员" name="operator">
                <Input />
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
        title="录入过磅结果"
        open={weighbridgeModalVisible}
        onOk={handleSubmitWeighbridge}
        onCancel={() => setWeighbridgeModalVisible(false)}
        destroyOnClose
        width={600}
      >
        <Form form={weighbridgeForm} layout="vertical">
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item label="过磅单号" name="ticket_no">
                <Input placeholder="系统自动生成或手动输入" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="舱位" name="hold_id">
                <Select options={holdOptions} allowClear />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="车牌号" name="vehicle_no" rules={[{ required: true }]}>
                <Input placeholder="如：鲁B12345" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="司机" name="driver">
                <Input placeholder="请输入司机姓名" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="毛重(吨)" name="gross_weight" rules={[{ required: true }]}>
                <InputNumber min={0} step={0.01} style={{ width: '100%' }} placeholder="车辆总重" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="皮重(吨)" name="tare_weight" rules={[{ required: true }]}>
                <InputNumber min={0} step={0.01} style={{ width: '100%' }} placeholder="车辆空重" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="过磅时间" name="weigh_time">
                <DatePicker showTime style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="操作员" name="operator">
                <Input />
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
        title="拍照/上传异常照片"
        open={photoModalVisible}
        onOk={handleSubmitPhotos}
        onCancel={() => {
          stopCamera()
          setPhotoModalVisible(false)
        }}
        destroyOnClose
        width={800}
        okText="保存"
      >
        <Form form={photoForm} layout="vertical">
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item label="舱位" name="hold_id">
                <Select options={holdOptions} allowClear />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item label="异常类型" name="exception_type">
                <Select
                  options={[
                    { value: 'damage', label: '货物破损' },
                    { value: 'wet', label: '水湿' },
                    { value: 'shortage', label: '短缺' },
                    { value: 'overflow', label: '溢装' },
                    { value: 'other', label: '其他' },
                  ]}
                />
              </Form.Item>
            </Col>
            <Col span={24}>
              <Form.Item label="描述" name="description">
                <Input.TextArea rows={2} placeholder="请描述异常情况" />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col span={12}>
              <div
                style={{
                  border: '1px dashed #d9d9d9',
                  borderRadius: 4,
                  padding: 12,
                  minHeight: 240,
                  background: '#fafafa',
                }}
              >
                <div style={{ marginBottom: 8, display: 'flex', justifyContent: 'space-between' }}>
                  <strong>摄像头拍照</strong>
                  <Space>
                    {!cameraActive ? (
                      <Button size="small" icon={<CameraOutlined />} type="primary" onClick={startCamera}>
                        打开相机
                      </Button>
                    ) : (
                      <>
                        <Button size="small" onClick={capturePhoto}>
                          拍照
                        </Button>
                        <Button size="small" danger onClick={stopCamera}>
                          关闭
                        </Button>
                      </>
                    )}
                  </Space>
                </div>
                {cameraActive && (
                  <div>
                    <video
                      ref={videoRef}
                      style={{ width: '100%', borderRadius: 4, background: '#000' }}
                      autoPlay
                      playsInline
                    />
                    {capturedPhoto && (
                      <img
                        src={capturedPhoto}
                        style={{ width: '100%', marginTop: 8, borderRadius: 4 }}
                        alt="拍照预览"
                      />
                    )}
                  </div>
                )}
                {!cameraActive && !capturedPhoto && (
                  <div
                    style={{
                      height: 180,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: '#999',
                    }}
                  >
                    点击"打开相机"开始拍照
                  </div>
                )}
              </div>
            </Col>
            <Col span={12}>
              <div
                style={{
                  border: '1px dashed #d9d9d9',
                  borderRadius: 4,
                  padding: 12,
                  minHeight: 240,
                  background: '#fafafa',
                }}
              >
                <div style={{ marginBottom: 8 }}>
                  <strong>上传照片</strong>
                </div>
                <Upload {...handleUploadProps} listType="picture-card">
                  <div>
                    <UploadOutlined />
                    <div style={{ marginTop: 8 }}>选择图片</div>
                  </div>
                </Upload>
              </div>
            </Col>
          </Row>
        </Form>
        <canvas ref={canvasRef} style={{ display: 'none' }} />
      </Modal>
    </div>
  )
}

export default WorkRecord
