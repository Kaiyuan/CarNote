<!--
  车辆管理页面 - 简化版
-->

<template>
  <div>
    <PageHeader eyebrow="Garage" title="车辆管理"
      description="集中维护车辆资料、动力类型、车贷与车险信息，为所有记录提供统一基础。">
      <template #actions>
        <Button label="添加车辆" icon="pi pi-plus" @click="openAddDialog" />
      </template>
    </PageHeader>

    <!-- 车辆列表 -->
    <DataTable :value="vehicles" :loading="loading" stripedRows responsiveLayout="stack" breakpoint="960px"
      class="responsive-table">
      <Column field="plate_number" header="车牌号" sortable></Column>
      <Column field="vin" header="车架号">
        <template #body="slotProps">
          {{ slotProps.data.vin || '--' }}
        </template>
      </Column>
      <Column field="brand" header="品牌"></Column>
      <Column field="model" header="型号"></Column>
      <Column field="power_type" header="动力类型">
        <template #body="slotProps">
          <Chip :label="getPowerTypeLabel(slotProps.data.power_type)"
            :class="'power-type-' + slotProps.data.power_type" />
        </template>
      </Column>
      <Column field="current_mileage" header="当前里程">
        <template #body="slotProps">
          {{ formatNumber(slotProps.data.current_mileage) }} km
        </template>
      </Column>
      <Column field="purchase_date" header="购车时间" sortable>
        <template #body="slotProps">{{ formatDate(slotProps.data.purchase_date) }}</template>
      </Column>
      <Column header="车贷">
        <template #body="slotProps">
          <span v-if="slotProps.data.has_car_loan">
            {{ slotProps.data.loan_periods || '-' }} 期 / ¥{{ formatCurrency(slotProps.data.loan_monthly_payment) }}
          </span>
          <span v-else class="text-500">无</span>
        </template>
      </Column>
      <Column header="操作" style="width: 8rem">
        <template #body="slotProps">
          <Button icon="pi pi-pencil" text rounded severity="secondary" @click="editVehicle(slotProps.data)" />
          <Button icon="pi pi-trash" text rounded severity="danger" @click="deleteVehicle(slotProps.data.id)" />
        </template>
      </Column>
      <template #empty>
        <div class="cn-empty">
          <i class="pi pi-car"></i>
          <div class="font-semibold text-900 mb-1">还没有车辆</div>
          <div class="text-600 mb-3">添加第一辆车，开始记录用车数据</div>
          <Button label="添加车辆" icon="pi pi-plus" @click="openAddDialog" />
        </div>
      </template>
    </DataTable>

    <!-- 添加/编辑对话框 -->
    <Dialog :visible="showDialog" @update:visible="showDialog = $event" :header="editingVehicle ? '编辑车辆' : '添加车辆'"
      :modal="true" :breakpoints="{ '960px': '85vw', '640px': '95vw' }" :style="{ width: '640px' }">
      <div class="vehicle-form-scroll">
        <!-- 基本信息 -->
        <h3 class="form-section-title">基本信息</h3>
        <div class="formgrid grid">
          <div class="field col-12 md:col-6">
            <label>车牌号 *</label>
            <InputText v-model="vehicleForm.plate_number" class="w-full" />
          </div>
          <div class="field col-12 md:col-6">
            <label>动力类型 *</label>
            <Dropdown v-model="vehicleForm.power_type" :options="powerTypes" optionLabel="label" optionValue="value"
              class="w-full" />
          </div>
          <div class="field col-12 md:col-6">
            <label>品牌</label>
            <InputText v-model="vehicleForm.brand" class="w-full" />
          </div>
          <div class="field col-12 md:col-6">
            <label>型号</label>
            <InputText v-model="vehicleForm.model" class="w-full" />
          </div>
          <div class="field col-12 md:col-6">
            <label>年份</label>
            <InputNumber v-model="vehicleForm.year" class="w-full" :useGrouping="false" />
          </div>
          <div class="field col-12 md:col-6">
            <label>车身颜色</label>
            <InputText v-model="vehicleForm.color" class="w-full" placeholder="如：珍珠白" />
          </div>
          <div class="field col-12 md:col-6">
            <label>车架号 (VIN)</label>
            <InputText v-model="vehicleForm.vin" class="w-full" maxlength="17" placeholder="17 位车架号" />
          </div>
          <div class="field col-12 md:col-6">
            <label>发动机号</label>
            <InputText v-model="vehicleForm.engine_number" class="w-full" />
          </div>
        </div>

        <!-- 车险与车辆参数 -->
        <h3 class="form-section-title">车险与车辆参数</h3>
        <div class="formgrid grid">
          <div class="field col-12 md:col-6">
            <label>初登日期</label>
            <Calendar v-model="vehicleForm.registration_date" class="w-full" dateFormat="yy-mm-dd" showIcon />
          </div>
          <div class="field col-12 md:col-6">
            <label>使用性质</label>
            <Dropdown v-model="vehicleForm.usage_nature" :options="usageNatureOptions" optionLabel="label"
              optionValue="value" class="w-full" placeholder="选择使用性质" />
          </div>
          <div class="field col-12 md:col-6">
            <label>排量 (L)</label>
            <InputNumber v-model="vehicleForm.displacement" class="w-full" :min="0" :minFractionDigits="1"
              :maxFractionDigits="2" placeholder="如 2.0" />
          </div>
          <div class="field col-12 md:col-6">
            <label>核定载客人数</label>
            <InputNumber v-model="vehicleForm.seats" class="w-full" :min="1" :max="100" suffix=" 座" />
          </div>
          <div class="field col-12 md:col-6">
            <label>购车价格 / 新车购置价 (元)</label>
            <InputNumber v-model="vehicleForm.purchase_price" class="w-full" :min="0" :maxFractionDigits="2" />
          </div>
          <div class="field col-12 md:col-6">
            <label>当前里程</label>
            <InputNumber v-model="vehicleForm.current_mileage" class="w-full" suffix=" km" />
          </div>
          <div class="field col-12 md:col-6">
            <label>购车时间</label>
            <Calendar v-model="vehicleForm.purchase_date" class="w-full" dateFormat="yy-mm-dd" showIcon />
          </div>
        </div>

        <!-- 车贷信息 -->
        <h3 class="form-section-title">车贷信息</h3>
        <div class="field">
          <div class="flex align-items-center gap-2">
            <Checkbox v-model="vehicleForm.has_car_loan" :binary="true" inputId="vehicle_has_loan" />
            <label for="vehicle_has_loan" class="loan-checkbox-label">有车贷</label>
          </div>
        </div>
        <div v-if="vehicleForm.has_car_loan" class="formgrid grid">
          <div class="field col-12 md:col-6">
            <label>车贷总期数</label>
            <InputNumber v-model="vehicleForm.loan_periods" class="w-full" :min="1" :max="600" suffix=" 期" />
          </div>
          <div class="field col-12 md:col-6">
            <label>每期还款 (元)</label>
            <InputNumber v-model="vehicleForm.loan_monthly_payment" class="w-full" :min="0"
              :maxFractionDigits="2" />
          </div>
          <div v-if="loanTotalEstimate" class="col-12 text-600 text-sm loan-total-hint">
            预计总还款：¥{{ formatCurrency(loanTotalEstimate) }}
          </div>
        </div>

        <div class="field">
          <label>备注</label>
          <Textarea v-model="vehicleForm.description" rows="2" class="w-full" />
        </div>
      </div>

      <template #footer>
        <Button label="取消" text @click="showDialog = false" />
        <Button label="保存" @click="saveVehicle" :loading="saving" />
      </template>
    </Dialog>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useToast } from 'primevue/usetoast'
import { vehicleAPI } from '../api'
import { formatDate as fmtDate, toLocalDateString, parseLocalDate } from '../utils/date'
import PageHeader from '../components/PageHeader.vue'

const toast = useToast()

// 状态
const vehicles = ref([])
const loading = ref(false)
const showDialog = ref(false)
const saving = ref(false)
const editingVehicle = ref(null)

const createEmptyForm = () => ({
  plate_number: '',
  brand: '',
  model: '',
  year: null,
  color: '',
  vin: '',
  engine_number: '',
  power_type: 'fuel',
  displacement: null,
  seats: null,
  purchase_price: null,
  current_mileage: 0,
  purchase_date: null,
  registration_date: null,
  usage_nature: '',
  has_car_loan: false,
  loan_periods: null,
  loan_monthly_payment: null,
  photo_url: '',
  description: ''
})

// 表单数据
const vehicleForm = ref(createEmptyForm())

// 动力类型选项
const powerTypes = [
  { label: '燃油', value: 'fuel' },
  { label: '纯电', value: 'electric' },
  { label: '混动', value: 'hybrid' }
]

// 使用性质选项
const usageNatureOptions = [
  { label: '非营运', value: '非营运' },
  { label: '营运', value: '营运' },
  { label: '租赁', value: '租赁' },
  { label: '公务', value: '公务' },
  { label: '其他', value: '其他' }
]

const toNumberOrNull = (value) => {
  if (value === null || value === undefined || value === '') return null
  const num = Number(value)
  return Number.isFinite(num) ? num : null
}

const loanTotalEstimate = computed(() => {
  const periods = Number(vehicleForm.value.loan_periods)
  const payment = Number(vehicleForm.value.loan_monthly_payment)
  if (!Number.isFinite(periods) || !Number.isFinite(payment) || periods <= 0 || payment <= 0) return null
  return periods * payment
})

// 获取车辆列表
const loadVehicles = async () => {
  loading.value = true
  try {
    const res = await vehicleAPI.getList()
    if (res.success) {
      vehicles.value = res.data
    }
  } catch (error) {
    toast.add({ severity: 'error', summary: '错误', detail: '加载失败', life: 3000 })
  } finally {
    loading.value = false
  }
}

const openAddDialog = () => {
  editingVehicle.value = null
  vehicleForm.value = createEmptyForm()
  showDialog.value = true
}

// 编辑车辆
const editVehicle = (vehicle) => {
  editingVehicle.value = vehicle
  vehicleForm.value = {
    ...createEmptyForm(),
    ...vehicle,
    year: toNumberOrNull(vehicle.year),
    displacement: toNumberOrNull(vehicle.displacement),
    seats: toNumberOrNull(vehicle.seats),
    purchase_price: toNumberOrNull(vehicle.purchase_price),
    current_mileage: Number(vehicle.current_mileage || 0),
    loan_periods: toNumberOrNull(vehicle.loan_periods),
    loan_monthly_payment: toNumberOrNull(vehicle.loan_monthly_payment),
    has_car_loan: vehicle.has_car_loan === true || vehicle.has_car_loan === 1 || vehicle.has_car_loan === '1',
    purchase_date: parseLocalDate(vehicle.purchase_date),
    registration_date: parseLocalDate(vehicle.registration_date),
    color: vehicle.color || '',
    vin: vehicle.vin || '',
    engine_number: vehicle.engine_number || '',
    usage_nature: vehicle.usage_nature || '',
    description: vehicle.description || ''
  }
  showDialog.value = true
}

// 保存车辆
const saveVehicle = async () => {
  if (!vehicleForm.value.plate_number || !vehicleForm.value.power_type) {
    toast.add({ severity: 'warn', summary: '提示', detail: '请填写必填项', life: 3000 })
    return
  }

  saving.value = true
  try {
    const form = vehicleForm.value
    const payload = {
      ...form,
      purchase_date: toLocalDateString(form.purchase_date),
      registration_date: toLocalDateString(form.registration_date),
      has_car_loan: !!form.has_car_loan,
      loan_periods: form.has_car_loan ? form.loan_periods : null,
      loan_monthly_payment: form.has_car_loan ? form.loan_monthly_payment : null
    }

    let res
    if (editingVehicle.value) {
      res = await vehicleAPI.update(editingVehicle.value.id, payload)
    } else {
      res = await vehicleAPI.create(payload)
    }

    if (res.success) {
      toast.add({ severity: 'success', summary: '成功', detail: res.message, life: 3000 })
      showDialog.value = false
      loadVehicles()
      resetForm()
    }
  } catch (error) {
    toast.add({ severity: 'error', summary: '错误', detail: error.message || '保存失败', life: 3000 })
  } finally {
    saving.value = false
  }
}

// 删除车辆
const deleteVehicle = async (id) => {
  if (!confirm('确定要删除这辆车吗？')) return

  try {
    const res = await vehicleAPI.delete(id)
    if (res.success) {
      toast.add({ severity: 'success', summary: '成功', detail: '删除成功', life: 3000 })
      loadVehicles()
    }
  } catch (error) {
    toast.add({ severity: 'error', summary: '错误', detail: '删除失败', life: 3000 })
  }
}

// 重置表单
const resetForm = () => {
  editingVehicle.value = null
  vehicleForm.value = createEmptyForm()
}

const formatDate = (date) => {
  return fmtDate(date, '未知')
}

const formatCurrency = (val) => {
  if (val === null || val === undefined || val === '') return '0.00'
  return Number(val).toFixed(2)
}

const getPowerTypeLabel = (type) => {
  const labels = { 'fuel': '燃油', 'electric': '纯电', 'hybrid': '混动' }
  return labels[type] || type
}

const formatNumber = (num) => num ? Number(num).toLocaleString() : 0

onMounted(() => {
  loadVehicles()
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

.vehicle-form-scroll {
  max-height: 70vh;
  overflow-y: auto;
  padding-right: 0.25rem;
}

.form-section-title {
  font-size: 0.95rem;
  font-weight: 700;
  color: var(--cn-text, #101828);
  margin: 0.25rem 0 0.75rem;
  padding-bottom: 0.4rem;
  border-bottom: 1px solid var(--cn-border, #e4e7ec);
}

.loan-checkbox-label {
  display: inline !important;
  margin: 0 !important;
  font-weight: 600;
}

.loan-total-hint {
  margin-top: -0.5rem;
}

.power-type-fuel {
  background-color: #fef3c7;
  color: #92400e;
}

.power-type-electric {
  background-color: #dbeafe;
  color: #1e40af;
}

.power-type-hybrid {
  background-color: #dcfce7;
  color: #166534;
}
</style>
