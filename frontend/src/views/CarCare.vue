<!--
  汽车美容 / 洗车记录页面
-->

<template>
  <div>
    <PageHeader eyebrow="Car Care" title="汽车美容/洗车"
      description="记录洗车、精洗美容、打蜡、内饰清洁与镀晶贴膜，掌握车辆养护花费。">
      <template #actions>
        <Button label="导出" icon="pi pi-download" severity="secondary" outlined @click="exportData" />
        <Button label="记录美容/洗车" icon="pi pi-plus" @click="openAddDialog" />
      </template>
    </PageHeader>

    <!-- 汇总指标 -->
    <div class="care-stats">
      <div class="care-stat-card">
        <span class="care-stat-icon"><i class="pi pi-star"></i></span>
        <div>
          <div class="care-stat-label">记录次数</div>
          <div class="care-stat-value">{{ stats.count }}</div>
        </div>
      </div>
      <div class="care-stat-card">
        <span class="care-stat-icon green"><i class="pi pi-wallet"></i></span>
        <div>
          <div class="care-stat-label">累计花费</div>
          <div class="care-stat-value">{{ formatCurrency(stats.totalCost) }}</div>
        </div>
      </div>
      <div class="care-stat-card">
        <span class="care-stat-icon orange"><i class="pi pi-calendar"></i></span>
        <div>
          <div class="care-stat-label">本月次数</div>
          <div class="care-stat-value">{{ stats.monthCount }}</div>
        </div>
      </div>
      <div class="care-stat-card">
        <span class="care-stat-icon purple"><i class="pi pi-chart-line"></i></span>
        <div>
          <div class="care-stat-label">本月花费</div>
          <div class="care-stat-value">{{ formatCurrency(stats.monthCost) }}</div>
        </div>
      </div>
    </div>

    <!-- 过滤器 -->
    <div class="cn-filter-bar">
      <div style="width: 16rem; max-width: 100%">
        <Dropdown v-model="filters.vehicle_id" :options="vehicles" optionLabel="plate_number" optionValue="id"
          showClear @change="loadRecords" placeholder="筛选车辆" class="w-full" />
      </div>
      <div style="width: 14rem; max-width: 100%">
        <Dropdown v-model="filters.service_type" :options="filterServiceTypeOptions" optionLabel="label" optionValue="value"
          showClear @change="loadRecords" placeholder="筛选服务类型" class="w-full" />
      </div>
    </div>

    <!-- 列表 -->
    <DataTable :value="records" :loading="loading" stripedRows paginator :rows="10"
      :rowsPerPageOptions="[10, 20, 50]" responsiveLayout="stack" breakpoint="960px" class="responsive-table"
      :emptyMessage="'暂无汽车美容/洗车记录'">
      <Column field="care_date" header="日期" sortable>
        <template #body="slotProps">
          {{ formatDateTime(slotProps.data.care_date) }}
        </template>
      </Column>
      <Column field="plate_number" header="车辆" sortable></Column>
      <Column field="service_type" header="服务类型" sortable>
        <template #body="slotProps">
          <Tag :value="getTypeLabel(slotProps.data.service_type)"
            :severity="getTypeSeverity(slotProps.data.service_type)" />
        </template>
      </Column>
      <Column field="description" header="项目描述" sortable
        style="max-width: 16rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">
        <template #body="slotProps">
          {{ slotProps.data.description || '--' }}
        </template>
      </Column>
      <Column field="service_provider" header="服务门店" sortable>
        <template #body="slotProps">
          {{ slotProps.data.service_provider || '--' }}
        </template>
      </Column>
      <Column field="mileage" header="里程" sortable>
        <template #body="slotProps">
          {{ formatNumber(slotProps.data.mileage) }} km
        </template>
      </Column>
      <Column field="cost" header="费用" sortable>
        <template #body="slotProps">
          {{ formatCurrency(slotProps.data.cost) }}
        </template>
      </Column>
      <Column header="操作" style="width: 100px">
        <template #body="slotProps">
          <Button icon="pi pi-pencil" text rounded v-tooltip.top="'编辑'" @click="editRecord(slotProps.data)" />
          <Button icon="pi pi-trash" text rounded severity="danger" v-tooltip.top="'删除'"
            @click="deleteRecord(slotProps.data.id)" />
        </template>
      </Column>
    </DataTable>

    <!-- 添加/编辑对话框 -->
    <Dialog :visible="showDialog" @update:visible="showDialog = $event" :header="editingRecord ? '编辑汽车美容/洗车记录' : '添加汽车美容/洗车记录'"
      :modal="true" :breakpoints="{ '960px': '85vw', '640px': '95vw' }" :style="{ width: '600px' }">
      <div class="field">
        <label>车辆 *</label>
        <Dropdown v-model="careForm.vehicle_id" :options="vehicles" optionLabel="plate_number" optionValue="id"
          placeholder="选择车辆" class="w-full" :disabled="!!editingRecord" />
      </div>

      <div class="formgrid grid">
        <div class="field col-12 md:col-6">
          <label>日期 *</label>
          <Calendar v-model="careForm.care_date" showTime hourFormat="24" dateFormat="yy-mm-dd" class="w-full" />
        </div>
        <div class="field col-12 md:col-6">
          <label>当前里程 (km) *</label>
          <InputNumber v-model="careForm.mileage" class="w-full" :min="0" />
        </div>
      </div>

      <div class="formgrid grid">
        <div class="field col-12 md:col-6">
          <label>服务类型 *</label>
          <AutoComplete v-model="serviceTypeText" :suggestions="serviceTypeSuggestions" @complete="searchServiceTypes"
            dropdown :minLength="0" :forceSelection="false" placeholder="选择或输入服务类型" class="w-full" />
          <small class="text-600">可选择常用类型，也可直接输入自定义类型</small>
        </div>
        <div class="field col-12 md:col-6">
          <label>费用 (元)</label>
          <InputNumber v-model="careForm.cost" class="w-full" :min="0" :maxFractionDigits="2"
            :inputProps="{ inputmode: 'decimal' }" />
        </div>
      </div>

      <div class="field">
        <label>服务门店 / 洗车店</label>
        <div class="p-inputgroup">
          <InputText v-model="careForm.service_provider" class="w-full" placeholder="输入门店名称" />
          <Button icon="pi pi-map-marker" @click="getCurrentLocation" v-tooltip="'获取当前位置'" />
          <Button icon="pi pi-map" severity="secondary" @click="showMapDialog = true" v-tooltip="'在地图上选择'" />
        </div>
        <div v-if="nearbyLocations.length > 0" class="mt-2 surface-100 p-2 border-round">
          <small class="text-600 block mb-1">发现附近门店 (点击自动填写):</small>
          <div class="flex flex-wrap gap-2">
            <Button v-for="loc in nearbyLocations" :key="loc.name" :label="loc.name" size="small" outlined
              severity="info" class="p-1 text-xs" @click="selectNearby(loc)" />
          </div>
        </div>
      </div>

      <div class="field">
        <label>项目描述</label>
        <Textarea v-model="careForm.description" rows="3" class="w-full"
          placeholder="例如：全车精洗、内饰深度清洁、打蜡、镀晶" />
      </div>

      <div class="field">
        <label>备注</label>
        <Textarea v-model="careForm.notes" rows="2" class="w-full" />
      </div>

      <template #footer>
        <Button label="取消" text @click="showDialog = false" />
        <Button label="保存" @click="saveRecord" :loading="saving" />
      </template>
    </Dialog>

    <!-- 地图选择对话框 -->
    <Dialog :visible="showMapDialog" @update:visible="showMapDialog = $event" header="选择位置" :modal="true"
      :breakpoints="{ '960px': '90vw', '640px': '95vw' }" :style="{ width: '800px', maxWidth: '95vw' }">
      <LocationPicker v-if="showMapDialog" :initialLat="careForm.location_lat" :initialLng="careForm.location_lng"
        @confirm="onLocationSelected" />
    </Dialog>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, defineAsyncComponent } from 'vue'
import { useToast } from 'primevue/usetoast'
import AutoComplete from 'primevue/autocomplete'
import { carCareAPI, vehicleAPI, locationsAPI } from '../api'
import PageHeader from '../components/PageHeader.vue'
import logger from '../utils/logger'
import { parseDate, formatDateTime, toUtcIsoString } from '../utils/date'

const LocationPicker = defineAsyncComponent(() => import('../components/LocationPicker.vue'))

const toast = useToast()

const records = ref([])
const vehicles = ref([])
const loading = ref(false)
const saving = ref(false)
const showDialog = ref(false)
const showMapDialog = ref(false)
const editingRecord = ref(null)
const nearbyLocations = ref([])

const filters = ref({
  vehicle_id: null,
  service_type: null
})

const knownServiceTypes = ref([])

const serviceTypeOptions = [
  { label: '洗车', value: 'wash' },
  { label: '精洗/美容', value: 'detailing' },
  { label: '打蜡', value: 'wax' },
  { label: '内饰清洁', value: 'interior' },
  { label: '镀晶/贴膜', value: 'coating' },
  { label: '其他', value: 'other' }
]

const filterServiceTypeOptions = computed(() => {
  const options = [...serviceTypeOptions]
  const seen = new Set(options.map(option => option.value))
  knownServiceTypes.value.forEach(type => {
    if (type && !seen.has(type)) {
      seen.add(type)
      options.push({ label: getTypeLabel(type), value: type })
    }
  })
  return options
})

const serviceTypeSuggestions = ref([])

const resolveServiceTypeInput = (value) => {
  const raw = value === undefined || value === null ? '' : String(value).trim()
  if (!raw) return ''
  const matched = serviceTypeOptions.find(option => option.label === raw || option.value === raw)
  return matched ? matched.value : raw
}

const allServiceTypeLabels = computed(() => {
  const labels = new Set(serviceTypeOptions.map(option => option.label))
  knownServiceTypes.value.forEach(type => {
    if (type) labels.add(getTypeLabel(type))
  })
  return Array.from(labels)
})

const searchServiceTypes = (event) => {
  const query = String(event?.query || '').trim().toLowerCase()
  const labels = allServiceTypeLabels.value
  serviceTypeSuggestions.value = query
    ? labels.filter(label => label.toLowerCase().includes(query))
    : labels
}

const defaultForm = {
  vehicle_id: null,
  care_date: new Date(),
  mileage: null,
  service_type: 'wash',
  service_provider: '',
  cost: null,
  description: '',
  location_name: '',
  location_lat: null,
  location_lng: null,
  notes: ''
}

const careForm = ref({ ...defaultForm })

const serviceTypeText = computed({
  get: () => {
    const type = careForm.value.service_type
    return type === undefined || type === null ? '' : getTypeLabel(type)
  },
  set: (value) => {
    const raw = value === undefined || value === null ? '' : String(value)
    const trimmed = raw.trim()
    const matched = serviceTypeOptions.find(option => option.label === trimmed || option.value === trimmed)
    careForm.value.service_type = matched ? matched.value : raw
  }
})

const stats = computed(() => {
  const list = records.value
  const now = new Date()
  let totalCost = 0
  let monthCount = 0
  let monthCost = 0

  list.forEach(rec => {
    const cost = parseFloat(rec.cost) || 0
    totalCost += cost
    const date = parseDate(rec.care_date)
    if (date && date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth()) {
      monthCount++
      monthCost += cost
    }
  })

  return {
    count: list.length,
    totalCost,
    monthCount,
    monthCost
  }
})

const loadVehicles = async () => {
  try {
    const res = await vehicleAPI.getList()
    if (res.success) vehicles.value = res.data
  } catch (error) {
    logger.error('Failed to load vehicles', error)
  }
}

const loadRecords = async () => {
  loading.value = true
  try {
    const params = {}
    if (filters.value.vehicle_id) params.vehicle_id = filters.value.vehicle_id
    if (filters.value.service_type) params.service_type = filters.value.service_type

    const res = await carCareAPI.getList(params)
    if (res.success) {
      const knownTypes = new Set(knownServiceTypes.value)
      res.data.forEach(rec => {
        if (rec.service_type) knownTypes.add(rec.service_type)
      })
      knownServiceTypes.value = Array.from(knownTypes)
      records.value = res.data.map(rec => ({
        ...rec,
        plate_number: rec.plate_number || vehicles.value.find(v => v.id === rec.vehicle_id)?.plate_number || '未知车辆'
      }))
    }
  } catch (error) {
    logger.error('Failed to load car care records', error)
    toast.add({ severity: 'error', summary: '错误', detail: '加载美容/洗车记录失败', life: 3000 })
  } finally {
    loading.value = false
  }
}

const openAddDialog = () => {
  editingRecord.value = null
  careForm.value = { ...defaultForm, care_date: new Date() }

  if (vehicles.value.length === 1) {
    careForm.value.vehicle_id = vehicles.value[0].id
  } else if (filters.value.vehicle_id) {
    careForm.value.vehicle_id = filters.value.vehicle_id
  }
  if (filters.value.service_type) {
    careForm.value.service_type = filters.value.service_type
  }

  nearbyLocations.value = []
  showDialog.value = true
}

const editRecord = (record) => {
  editingRecord.value = record
  careForm.value = {
    ...defaultForm,
    ...record,
    care_date: parseDate(record.care_date) || new Date(),
    cost: record.cost != null ? Number(record.cost) : null
  }
  nearbyLocations.value = []
  showDialog.value = true
}

const saveRecord = async () => {
  const form = careForm.value
  const serviceType = resolveServiceTypeInput(form.service_type)
  if (!form.vehicle_id || !form.care_date || form.mileage === null || form.mileage === undefined || form.mileage === '' || !serviceType) {
    toast.add({ severity: 'warn', summary: '提示', detail: '请填写必填项 (车辆、日期、里程、服务类型)', life: 3000 })
    return
  }
  if (serviceType.length > 50) {
    toast.add({ severity: 'warn', summary: '提示', detail: '服务类型不能超过 50 个字符', life: 3000 })
    return
  }

  saving.value = true
  try {
    const data = {
      ...form,
      service_type: serviceType,
      care_date: toUtcIsoString(form.care_date),
      location_name: form.location_name || form.service_provider || null
    }

    let res
    if (editingRecord.value) {
      res = await carCareAPI.update(editingRecord.value.id, data)
    } else {
      res = await carCareAPI.create(data)
    }

    if (res.success) {
      toast.add({ severity: 'success', summary: '成功', detail: res.message, life: 3000 })
      showDialog.value = false
      loadRecords()
    }
  } catch (error) {
    toast.add({ severity: 'error', summary: '错误', detail: error.message || '保存失败', life: 3000 })
  } finally {
    saving.value = false
  }
}

const deleteRecord = async (id) => {
  if (!confirm('确定要删除这条美容/洗车记录吗？')) return
  try {
    const res = await carCareAPI.delete(id)
    if (res.success) {
      toast.add({ severity: 'success', summary: '成功', detail: '删除成功', life: 3000 })
      loadRecords()
    }
  } catch (error) {
    toast.add({ severity: 'error', summary: '错误', detail: error.message || '删除失败', life: 3000 })
  }
}

const getCurrentLocation = () => {
  if ('geolocation' in navigator) {
    navigator.geolocation.getCurrentPosition((position) => {
      const lat = position.coords.latitude
      const lng = position.coords.longitude
      careForm.value.location_lat = lat
      careForm.value.location_lng = lng
      toast.add({ severity: 'success', summary: '已获取位置', detail: '坐标已自动填入', life: 2000 })
      searchNearby(lat, lng)
    }, (error) => {
      toast.add({ severity: 'error', summary: '错误', detail: '无法获取位置: ' + error.message, life: 3000 })
    })
  } else {
    toast.add({ severity: 'warn', summary: '不支持', detail: '您的浏览器不支持地理位置', life: 3000 })
  }
}

const searchNearby = async (lat, lng) => {
  try {
    const res = await locationsAPI.searchNearby({ lat, lng })
    if (res.success) nearbyLocations.value = res.data
  } catch (e) {
    logger.error('Nearby search failed', e)
  }
}

const selectNearby = (loc) => {
  careForm.value.service_provider = loc.name
  careForm.value.location_name = loc.name
  careForm.value.location_lat = loc.latitude
  careForm.value.location_lng = loc.longitude
  toast.add({ severity: 'info', summary: '已选择门店', detail: loc.name, life: 2000 })
}

const onLocationSelected = (loc) => {
  careForm.value.location_lat = loc.lat
  careForm.value.location_lng = loc.lng
  showMapDialog.value = false
  searchNearby(loc.lat, loc.lng)
}

const getTypeLabel = (type) => {
  const map = {
    wash: '洗车',
    detailing: '精洗/美容',
    wax: '打蜡',
    interior: '内饰清洁',
    coating: '镀晶/贴膜',
    other: '其他'
  }
  return map[type] || type
}

const getTypeSeverity = (type) => {
  const map = {
    wash: 'info',
    detailing: 'success',
    wax: 'warning',
    interior: 'info',
    coating: 'success',
    other: 'secondary'
  }
  return map[type] || 'info'
}

const formatNumber = (num) => (num === null || num === undefined || num === '') ? 0 : Number(num).toLocaleString()
const formatCurrency = (val) => (val === null || val === undefined || val === '') ? '¥0.00' : '¥' + Number(val).toFixed(2)

const exportData = () => {
  if (records.value.length === 0) {
    toast.add({ severity: 'warn', summary: '提示', detail: '没有数据可导出', life: 3000 })
    return
  }

  const headers = ['日期', '车牌号', '里程(km)', '服务类型', '项目描述', '服务门店', '费用(元)', '地点', '备注']
  const rows = records.value.map(rec => [
    formatDateTime(rec.care_date),
    rec.plate_number,
    rec.mileage,
    getTypeLabel(rec.service_type),
    rec.description || '',
    rec.service_provider || '',
    rec.cost || '',
    rec.location_name || '',
    rec.notes || ''
  ])

  const csvContent = [
    headers.join(','),
    ...rows.map(row => row.map(cell => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(','))
  ].join('\n')

  const blob = new Blob([`\uFEFF${csvContent}`], { type: 'text/csv;charset=utf-8;' })
  const link = document.createElement('a')
  const url = URL.createObjectURL(blob)
  link.href = url
  link.download = `汽车美容洗车_${new Date().toISOString().split('T')[0]}.csv`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)

  toast.add({ severity: 'success', summary: '成功', detail: `已导出 ${records.value.length} 条记录`, life: 3000 })
}

onMounted(async () => {
  await loadVehicles()
  loadRecords()
})
</script>

<style scoped>
.field {
  margin-bottom: 1rem;
}

.field label {
  display: block;
  margin-bottom: 0.5rem;
  font-weight: 600;
}

.care-stats {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 1rem;
  margin-bottom: 1.25rem;
}

.care-stat-card {
  display: flex;
  align-items: center;
  gap: 0.85rem;
  padding: 1rem 1.1rem;
  background: var(--cn-card, #fff);
  border: 1px solid var(--cn-border, #e5e7eb);
  border-radius: 14px;
}

.care-stat-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2.5rem;
  height: 2.5rem;
  flex: 0 0 auto;
  border-radius: 11px;
  background: rgba(37, 99, 235, 0.12);
  color: #2563eb;
  font-size: 1.05rem;
}

.care-stat-icon.green {
  background: rgba(16, 185, 129, 0.12);
  color: #059669;
}

.care-stat-icon.orange {
  background: rgba(245, 158, 11, 0.14);
  color: #d97706;
}

.care-stat-icon.purple {
  background: rgba(139, 92, 246, 0.14);
  color: #7c3aed;
}

.care-stat-label {
  font-size: 0.82rem;
  color: var(--cn-muted, #667085);
  margin-bottom: 0.2rem;
}

.care-stat-value {
  font-size: 1.35rem;
  font-weight: 700;
  color: var(--cn-text, #101828);
  line-height: 1.2;
}

@media screen and (max-width: 960px) {
  .care-stats {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media screen and (max-width: 640px) {
  .responsive-table :deep(.p-datatable-thead) {
    display: none !important;
  }
}
</style>
