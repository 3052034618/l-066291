import { Routes, Route, Navigate, useNavigate, useLocation } from 'react-router-dom'
import { Layout, Menu, Badge, Button, Space, Tooltip } from 'antd'
import {
  ShopOutlined,
  DashboardOutlined,
  FileTextOutlined,
  CheckCircleOutlined,
  CloudSyncOutlined,
  WifiOutlined,
  DisconnectOutlined,
} from '@ant-design/icons'
import { useState, useEffect } from 'react'
import VoyageList from './pages/VoyageList'
import HoldDetail from './pages/HoldDetail'
import WorkRecord from './pages/WorkRecord'
import DifferenceConfirm from './pages/DifferenceConfirm'
import { useAppStore } from './store'
import { api } from './utils/api'

const { Header, Sider, Content } = Layout

function App() {
  const navigate = useNavigate()
  const location = useLocation()
  const [collapsed, setCollapsed] = useState(false)
  const { isOnline, setOnline, pendingSyncCount, setPendingSyncCount, currentVoyage } = useAppStore()

  useEffect(() => {
    const updateOnlineStatus = () => setOnline(navigator.onLine)
    window.addEventListener('online', updateOnlineStatus)
    window.addEventListener('offline', updateOnlineStatus)
    updateOnlineStatus()
    return () => {
      window.removeEventListener('online', updateOnlineStatus)
      window.removeEventListener('offline', updateOnlineStatus)
    }
  }, [setOnline])

  useEffect(() => {
    const fetchPending = async () => {
      try {
        const pending = await api.offline.listPending()
        setPendingSyncCount(pending.length)
      } catch (e) {
        console.error(e)
      }
    }
    fetchPending()
    const timer = setInterval(fetchPending, 30000)
    return () => clearInterval(timer)
  }, [setPendingSyncCount])

  const handleSync = async () => {
    await api.offline.sync()
    const pending = await api.offline.listPending()
    setPendingSyncCount(pending.length)
  }

  const menuItems = [
    {
      key: '/voyages',
      icon: <ShopOutlined />,
      label: '航次列表',
    },
    {
      key: '/holds',
      icon: <DashboardOutlined />,
      label: '舱位明细',
      disabled: !currentVoyage,
    },
    {
      key: '/work',
      icon: <FileTextOutlined />,
      label: '作业记录',
      disabled: !currentVoyage,
    },
    {
      key: '/difference',
      icon: <CheckCircleOutlined />,
      label: '差异确认',
      disabled: !currentVoyage,
    },
  ]

  const selectedKey = location.pathname.startsWith('/holds')
    ? '/holds'
    : location.pathname.startsWith('/work')
    ? '/work'
    : location.pathname.startsWith('/difference')
    ? '/difference'
    : '/voyages'

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Sider collapsible collapsed={collapsed} onCollapse={setCollapsed} theme="dark">
        <div
          style={{
            height: 48,
            margin: 16,
            background: 'rgba(255, 255, 255, 0.2)',
            borderRadius: 4,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'white',
            fontWeight: 'bold',
            fontSize: collapsed ? 14 : 16,
          }}
        >
          {collapsed ? '理货' : '水路理货系统'}
        </div>
        <Menu
          theme="dark"
          mode="inline"
          selectedKeys={[selectedKey]}
          items={menuItems}
          onClick={({ key }) => navigate(key)}
        />
      </Sider>
      <Layout>
        <Header
          style={{
            padding: '0 24px',
            background: 'white',
            borderBottom: '1px solid #f0f0f0',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <div style={{ fontSize: 18, fontWeight: 600 }}>
            {currentVoyage ? (
              <>
                当前航次：<span style={{ color: '#1677ff' }}>{currentVoyage.voyage_no}</span>
                <span style={{ marginLeft: 16, fontSize: 14, color: '#666' }}>
                  {currentVoyage.vessel_name}
                </span>
              </>
            ) : (
              <span style={{ color: '#999' }}>请先选择或创建航次</span>
            )}
          </div>
          <Space>
            <Tooltip title={isOnline ? '在线' : '离线'}>
              <Button
                type="text"
                icon={isOnline ? <WifiOutlined style={{ color: '#52c41a' }} /> : <DisconnectOutlined style={{ color: '#ff4d4f' }} />}
              />
            </Tooltip>
            <Tooltip title="同步数据">
              <Badge count={pendingSyncCount} size="small">
                <Button icon={<CloudSyncOutlined />} onClick={handleSync} />
              </Badge>
            </Tooltip>
          </Space>
        </Header>
        <Content style={{ margin: 16, padding: 24, background: 'white', borderRadius: 8, minHeight: 'calc(100vh - 112px)' }}>
          <Routes>
            <Route path="/" element={<Navigate to="/voyages" replace />} />
            <Route path="/voyages" element={<VoyageList />} />
            <Route path="/holds" element={<HoldDetail />} />
            <Route path="/work" element={<WorkRecord />} />
            <Route path="/difference" element={<DifferenceConfirm />} />
          </Routes>
        </Content>
      </Layout>
    </Layout>
  )
}

export default App
