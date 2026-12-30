<template>
    <div>
        <PageHeader eyebrow="Administration" title="系统管理"
            description="配置站点信息、邮件服务、用户权限与全局数据。" />

        <TabView :activeIndex="activeTab" @update:activeIndex="activeTab = $event">
            <!-- 1. 系统设置 (原 341) -->
            <TabPanel header="系统设置">
                <div class="grid">
                    <!-- 站点基础设置 -->
                    <div class="col-12 md:col-6 lg:col-4">
                        <Card class="shadow-2">
                            <template #title>站点基础信息</template>
                            <template #content>
                                <div class="field mb-3">
                                    <label>网站名称</label>
                                    <InputText v-model="siteBranding.site_name" placeholder="例如: 我的爱车日志"
                                        class="w-full" />
                                </div>
                                <div class="field mb-3">
                                    <label>网站描述 (Meta)</label>
                                    <Textarea v-model="siteBranding.site_description" rows="2" class="w-full"
                                        placeholder="用于 SEO 或 PWA 描述" />
                                </div>
                                <div class="field mb-3">
                                    <label>网站图标 (PWA)</label>
                                    <div class="flex align-items-center gap-3">
                                        <div class="border-circle bg-primary overflow-hidden flex align-items-center justify-content-center"
                                            style="width: 4rem; height: 4rem; flex-shrink: 0">
                                            <img v-if="siteStore.state.siteIcon" :src="siteStore.state.siteIcon"
                                                style="width: 100%; height: 100%; object-fit: cover" />
                                            <i v-else class="pi pi-car text-2xl"></i>
                                        </div>
                                        <div class="flex-1">
                                            <input type="file" ref="iconInput" hidden accept="image/jpeg,image/png,image/webp"
                                                @change="onIconFileSelect" />
                                            <Button label="上传图标" icon="pi pi-upload" severity="secondary"
                                                @click="$refs.iconInput.click()" class="p-button-sm w-full"
                                                :loading="uploadingIcon" />
                                            <p class="text-xs text-500 mt-2">推荐分辨率 512x512</p>
                                        </div>
                                    </div>
                                </div>
                                <div class="field-checkbox mb-4">
                                    <Checkbox v-model="siteBranding.allow_registration" :binary="true" />
                                    <label class="ml-2">允许新用户注册</label>
                                </div>
                                <div class="field-checkbox mb-4">
                                    <Checkbox v-model="siteBranding.debug_mode" :binary="true" />
                                    <label class="ml-2">调试模式 (控制台输出)</label>
                                </div>
                                <div class="field-checkbox mb-4">
                                    <Checkbox v-model="siteBranding.email_verification_enabled" :binary="true" />
                                    <label class="ml-2">强制开启注册邮箱验证</label>
                                </div>
                                <Button label="保存站点设置" icon="pi pi-save" @click="saveBranding" class="w-full"
                                    :loading="savingBranding" />
                            </template>
                        </Card>
                    </div>

                    <div class="col-12 md:col-6 lg:col-4">
                        <Card class="shadow-2">
                            <template #title>SMTP 邮箱设置</template>
                            <template #content>
                                <div class="field mb-3">
                                    <label>SMTP 服务器</label>
                                    <InputText v-model="smtpConfig.smtp_host" placeholder="smtp.example.com"
                                        class="w-full" />
                                </div>
                                <div class="field mb-3">
                                    <label>端口</label>
                                    <InputNumber v-model="smtpConfig.smtp_port" :useGrouping="false" placeholder="465"
                                        class="w-full" />
                                </div>
                                <div class="field-checkbox mb-3">
                                    <Checkbox v-model="smtpSecure" :binary="true" />
                                    <label class="ml-2">使用 SSL (Secure)</label>
                                </div>
                                <div class="field mb-3">
                                    <label>用户名</label>
                                    <InputText v-model="smtpConfig.smtp_user" class="w-full" />
                                </div>
                                <div class="field mb-3">
                                    <label>密码/授权码</label>
                                    <InputText v-model="smtpConfig.smtp_pass" type="password" class="w-full" />
                                </div>
                                <div class="field mb-3">
                                    <label>发件人 (From)</label>
                                    <InputText v-model="smtpConfig.smtp_from" placeholder="noreply@domain.com"
                                        class="w-full" />
                                </div>
                                <Button label="保存配置" @click="saveSmtp" class="w-full mt-2" :loading="saving" />
                            </template>
                        </Card>
                    </div>

                    <div class="col-12 md:col-6 lg:col-4">
                        <Card class="shadow-2">
                            <template #title>附加/高级设置</template>
                            <template #content>
                                <div class="field mb-3">
                                    <label>网站统计代码 (Scripts)</label>
                                    <Textarea v-model="siteBranding.website_analytics" rows="5"
                                        class="w-full font-mono text-sm"
                                        placeholder="在此粘贴 Cloudflare Web Analytics 或 Google Analytics 的代码段" />
                                    <small class="text-500">此代码将插入到页面中，用于数据分析。支持 HTML/JS 段落。</small>
                                </div>
                                <div class="field mb-3">
                                    <label>底部版权说明 (HTML)</label>
                                    <Textarea v-model="siteBranding.footer_copyright" rows="2"
                                        class="w-full font-mono text-sm" placeholder="例如: &copy; 2026 CarNote." />
                                    <small class="text-500">显示在页面最底部的自定义文案，支持 HTML。</small>
                                </div>
                                <Button label="保存高级设置" icon="pi pi-save" @click="saveBranding" class="w-full"
                                    :loading="savingBranding" />
                            </template>
                        </Card>
                    </div>
                </div>
            </TabPanel>


            <!-- 2. 用户管理 -->
            <TabPanel header="用户管理">
                <div class="mb-4 flex flex-column md:flex-row md:justify-content-between md:align-items-center gap-3">
                    <h2 class="m-0">注册用户</h2>
                    <div class="flex flex-wrap gap-2">
                        <span class="p-input-icon-left flex-1 md:flex-none">
                            <i class="pi pi-search" />
                            <InputText v-model="userSearch" placeholder="搜索用户名/昵称" class="w-full md:w-auto" />
                        </span>
                        <Button label="新建用户" icon="pi pi-plus" severity="success" @click="newUser" />
                        <Button icon="pi pi-refresh" rounded text @click="loadUsers" />
                    </div>
                </div>
                <DataTable :value="filteredUsers" :loading="loading" stripedRows responsiveLayout="stack"
                    breakpoint="960px" class="responsive-table"
                    paginator :rows="10" :rowsPerPageOptions="[10, 20, 50]"
                    paginatorTemplate="FirstPageLink PrevPageLink PageLinks NextPageLink LastPageLink RowsPerPageDropdown CurrentPageReport"
                    currentPageReportTemplate="共 {totalRecords} 位用户，当前第 {first}-{last} 条">
                    <Column field="id" header="ID" sortable style="width: 50px"></Column>
                    <Column field="username" header="用户名" sortable></Column>
                    <Column field="nickname" header="昵称" sortable></Column>
                    <Column field="email" header="邮箱" sortable>
                        <template #body="slotProps">
                            <span class="text-overflow-ellipsis overflow-hidden white-space-nowrap block"
                                style="max-width: 150px" :title="slotProps.data.email">
                                {{ slotProps.data.email }}
                            </span>
                        </template>
                    </Column>
                    <Column field="role" header="角色" sortable>
                        <template #body="slotProps">
                            <Tag :value="slotProps.data.role"
                                :severity="slotProps.data.role === 'admin' ? 'danger' : 'success'" />
                        </template>
                    </Column>
                    <Column header="会员状态">
                        <template #body="slotProps">
                            <div v-if="slotProps.data.vip_tier && slotProps.data.vip_tier !== 'ordinary'"
                                class="flex flex-column">
                                <Tag :value="getVipTierLabel(slotProps.data.vip_tier)"
                                    :severity="slotProps.data.vip_tier === 'premium' ? 'warning' : 'info'" />
                                <small class="text-500 mt-1" v-if="slotProps.data.vip_expiry">
                                    {{ formatDateTime(slotProps.data.vip_expiry) }} 到期
                                </small>
                            </div>
                            <span v-else class="text-500 text-sm">普通用户</span>
                        </template>
                    </Column>
                    <Column field="is_verified" header="邮箱验证" sortable>
                        <template #body="slotProps">
                            <Tag :value="slotProps.data.is_verified ? '已验证' : '待验证'"
                                :severity="slotProps.data.is_verified ? 'success' : 'warning'" />
                        </template>
                    </Column>
                    <Column field="is_disabled" header="状态" sortable>
                        <template #body="slotProps">
                            <Tag :value="slotProps.data.is_disabled ? '禁用' : '正常'"
                                :severity="slotProps.data.is_disabled ? 'danger' : 'success'" />
                        </template>
                    </Column>
                    <Column header="操作">
                        <template #body="slotProps">
                            <div class="flex gap-2">
                                <Button icon="pi pi-pencil" rounded text @click="editUser(slotProps.data)" />
                                <Button icon="pi pi-key" rounded text severity="warning"
                                    @click="confirmResetPwd(slotProps.data)" />
                                <Button :icon="slotProps.data.is_disabled ? 'pi pi-check' : 'pi pi-ban'" rounded text
                                    :severity="slotProps.data.is_disabled ? 'success' : 'danger'"
                                    @click="toggleUserStatus(slotProps.data)" />
                            </div>
                        </template>
                    </Column>
                </DataTable>
            </TabPanel>

            <!-- 全局数据管理 -->
            <TabPanel header="全量数据管理">
                <div class="admin-data-overview">
                    <button v-for="stat in mgmtStats" :key="stat.key" type="button" class="admin-data-stat"
                        :class="[`tone-${stat.tone}`, { active: mgmtTab === stat.tab }]" @click="mgmtTab = stat.tab">
                        <span class="admin-data-stat-icon"><i :class="stat.icon"></i></span>
                        <span class="admin-data-stat-body">
                            <span class="admin-data-stat-label">{{ t(stat.label) }}</span>
                            <strong>{{ stat.value }}</strong>
                        </span>
                        <i class="pi pi-arrow-right admin-data-stat-arrow"></i>
                    </button>
                </div>

                <div class="admin-data-filters">
                    <div class="admin-data-filters-row">
                        <span class="p-input-icon-left admin-data-search">
                            <i class="pi pi-search" />
                            <InputText v-model="mgmtFilters.q" :placeholder="t('搜索车牌、用户或记录内容')"
                                @keyup.enter="applyMgmtFilters" />
                        </span>
                        <Dropdown v-model="mgmtFilters.user_id" :options="users" optionLabel="username"
                            optionValue="id" showClear :placeholder="t('全部用户')" @change="onMgmtFilterChange" />
                        <Dropdown v-model="mgmtFilters.vehicle_id" :options="mgmtVehicles"
                            optionLabel="plate_number" optionValue="id" showClear :placeholder="t('全部车辆')"
                            @change="applyMgmtFilters" />
                        <Calendar v-model="mgmtFilters.dateRange" selectionMode="range" :manualInput="false"
                            :placeholder="t('选择日期范围')" showIcon />
                        <Button :label="t('查询')" icon="pi pi-search" @click="applyMgmtFilters" />
                        <Button :label="t('重置')" icon="pi pi-filter-slash" text @click="resetMgmtFilters" />
                        <Button icon="pi pi-refresh" text rounded :loading="loading" @click="loadMgmtRecords"
                            v-tooltip.top="t('刷新')" />
                    </div>
                    <div class="admin-data-summary">
                        <span>{{ mgmtTotal }} {{ t('条') }}</span>
                        <span v-if="hasMgmtFilters" class="admin-data-filter-hint">
                            <i class="pi pi-filter"></i> {{ t('已应用筛选') }}
                        </span>
                    </div>
                </div>

                <TabView :activeIndex="mgmtTab" @update:activeIndex="mgmtTab = $event">
                    <TabPanel :header="t('车辆列表') + ' (' + mgmtData.vehicles.length + ')'">
                        <DataTable :value="mgmtData.vehicles" :loading="loading" stripedRows paginator :rows="20"
                            :rowsPerPageOptions="[10, 20, 50, 100]" responsiveLayout="stack" breakpoint="960px"
                            class="responsive-table" :emptyMessage="t('暂无数据')"
                            :key="'mgmt-vehicles-' + mgmtTableVersion"
                            paginatorTemplate="FirstPageLink PrevPageLink PageLinks NextPageLink LastPageLink RowsPerPageDropdown CurrentPageReport"
                            :currentPageReportTemplate="t('显示 {first} 至 {last} 条，共 {totalRecords} 条')">
                            <Column field="owner_name" header="所属用户" sortable></Column>
                            <Column field="plate_number" header="车牌号" sortable></Column>
                            <Column field="brand" header="品牌" sortable></Column>
                            <Column field="model" header="型号" sortable></Column>
                            <Column field="power_type" header="动力类型" sortable>
                                <template #body="slotProps">
                                    <Tag :value="getPowerTypeLabel(slotProps.data.power_type)"
                                        :severity="getPowerTypeSeverity(slotProps.data.power_type)" />
                                </template>
                            </Column>
                            <Column field="current_mileage" header="当前里程 (km)" sortable>
                                <template #body="slotProps">{{ formatNumber(slotProps.data.current_mileage) }}</template>
                            </Column>
                            <Column field="purchase_date" header="购车时间" sortable>
                                <template #body="slotProps">{{ formatDate(slotProps.data.purchase_date) }}</template>
                            </Column>
                            <Column header="操作" style="width: 100px">
                                <template #body="slotProps">
                                    <Button icon="pi pi-pencil" text rounded v-tooltip.top="t('编辑')"
                                        @click="editMgmtItem('vehicle', slotProps.data)" />
                                    <Button icon="pi pi-trash" text rounded severity="danger"
                                        v-tooltip.top="t('删除')" @click="deleteMgmtItem('vehicle', slotProps.data.id)" />
                                </template>
                            </Column>
                        </DataTable>
                    </TabPanel>

                    <TabPanel :header="t('能耗记录') + ' (' + mgmtData.energy.length + ')'">
                        <DataTable :value="mgmtData.energy" :loading="loading" stripedRows paginator :rows="20"
                            :rowsPerPageOptions="[10, 20, 50, 100, 200]" responsiveLayout="stack" breakpoint="960px"
                            class="responsive-table" :emptyMessage="t('暂无数据')"
                            :key="'mgmt-energy-' + mgmtTableVersion"
                            paginatorTemplate="FirstPageLink PrevPageLink PageLinks NextPageLink LastPageLink RowsPerPageDropdown CurrentPageReport"
                            :currentPageReportTemplate="t('显示 {first} 至 {last} 条，共 {totalRecords} 条')">
                            <Column field="owner_name" header="用户" sortable></Column>
                            <Column field="plate_number" header="车辆" sortable></Column>
                            <Column field="log_date" header="日期" sortable>
                                <template #body="slotProps">{{ formatDate(slotProps.data.log_date) }}</template>
                            </Column>
                            <Column field="energy_type" header="类型" sortable>
                                <template #body="slotProps">
                                    <Tag :value="getEnergyTypeLabel(slotProps.data.energy_type)"
                                        :severity="slotProps.data.energy_type === 'electric' ? 'success' : 'warning'" />
                                </template>
                            </Column>
                            <Column field="fuel_type" header="油品" sortable>
                                <template #body="slotProps">
                                    <Tag v-if="slotProps.data.energy_type === 'fuel' && slotProps.data.fuel_type"
                                        :value="slotProps.data.fuel_type" severity="info" />
                                    <span v-else class="text-400">--</span>
                                </template>
                            </Column>
                            <Column field="mileage" header="里程 (km)" sortable>
                                <template #body="slotProps">{{ formatNumber(slotProps.data.mileage) }}</template>
                            </Column>
                            <Column field="amount" header="数量" sortable></Column>
                            <Column field="cost" header="花费" sortable>
                                <template #body="slotProps">{{ formatCurrency(slotProps.data.cost) }}</template>
                            </Column>
                            <Column header="操作" style="width: 100px">
                                <template #body="slotProps">
                                    <Button icon="pi pi-pencil" text rounded v-tooltip.top="t('编辑')"
                                        @click="editMgmtItem('energy', slotProps.data)" />
                                    <Button icon="pi pi-trash" text rounded severity="danger"
                                        v-tooltip.top="t('删除')" @click="deleteMgmtItem('energy', slotProps.data.id)" />
                                </template>
                            </Column>
                        </DataTable>
                    </TabPanel>

                    <TabPanel :header="t('保养维修') + ' (' + mgmtData.maintenance.length + ')'">
                        <DataTable :value="mgmtData.maintenance" :loading="loading" stripedRows paginator :rows="20"
                            :rowsPerPageOptions="[10, 20, 50, 100]" responsiveLayout="stack" breakpoint="960px"
                            class="responsive-table" :emptyMessage="t('暂无数据')"
                            :key="'mgmt-maintenance-' + mgmtTableVersion"
                            paginatorTemplate="FirstPageLink PrevPageLink PageLinks NextPageLink LastPageLink RowsPerPageDropdown CurrentPageReport"
                            :currentPageReportTemplate="t('显示 {first} 至 {last} 条，共 {totalRecords} 条')">
                            <Column field="owner_name" header="用户" sortable></Column>
                            <Column field="plate_number" header="车辆" sortable></Column>
                            <Column field="maintenance_date" header="日期" sortable>
                                <template #body="slotProps">{{ formatDate(slotProps.data.maintenance_date) }}</template>
                            </Column>
                            <Column field="type" header="类型" sortable></Column>
                            <Column field="description" header="项目" sortable
                                style="max-width: 220px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;"></Column>
                            <Column field="cost" header="金额" sortable>
                                <template #body="slotProps">{{ formatCurrency(slotProps.data.cost) }}</template>
                            </Column>
                            <Column header="操作" style="width: 100px">
                                <template #body="slotProps">
                                    <Button icon="pi pi-pencil" text rounded v-tooltip.top="t('编辑')"
                                        @click="editMgmtItem('maintenance', slotProps.data)" />
                                    <Button icon="pi pi-trash" text rounded severity="danger"
                                        v-tooltip.top="t('删除')" @click="deleteMgmtItem('maintenance', slotProps.data.id)" />
                                </template>
                            </Column>
                        </DataTable>
                    </TabPanel>

                    <TabPanel :header="t('汽车美容/洗车') + ' (' + mgmtData.carCare.length + ')'">
                        <DataTable :value="mgmtData.carCare" :loading="loading" stripedRows paginator :rows="20"
                            :rowsPerPageOptions="[10, 20, 50, 100]" responsiveLayout="stack" breakpoint="960px"
                            class="responsive-table" :emptyMessage="t('暂无数据')"
                            :key="'mgmt-car-care-' + mgmtTableVersion"
                            paginatorTemplate="FirstPageLink PrevPageLink PageLinks NextPageLink LastPageLink RowsPerPageDropdown CurrentPageReport"
                            :currentPageReportTemplate="t('显示 {first} 至 {last} 条，共 {totalRecords} 条')">
                            <Column field="owner_name" header="用户" sortable></Column>
                            <Column field="plate_number" header="车辆" sortable></Column>
                            <Column field="care_date" header="日期" sortable>
                                <template #body="slotProps">{{ formatDate(slotProps.data.care_date) }}</template>
                            </Column>
                            <Column field="service_type" header="服务类型" sortable>
                                <template #body="slotProps">
                                    <Tag :value="getCarCareTypeLabel(slotProps.data.service_type)"
                                        :severity="getCarCareTypeSeverity(slotProps.data.service_type)" />
                                </template>
                            </Column>
                            <Column field="description" header="项目" sortable
                                style="max-width: 220px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;"></Column>
                            <Column field="service_provider" header="服务门店" sortable></Column>
                            <Column field="cost" header="金额" sortable>
                                <template #body="slotProps">{{ formatCurrency(slotProps.data.cost) }}</template>
                            </Column>
                            <Column header="操作" style="width: 100px">
                                <template #body="slotProps">
                                    <Button icon="pi pi-pencil" text rounded v-tooltip.top="t('编辑')"
                                        @click="editMgmtItem('carCare', slotProps.data)" />
                                    <Button icon="pi pi-trash" text rounded severity="danger"
                                        v-tooltip.top="t('删除')" @click="deleteMgmtItem('carCare', slotProps.data.id)" />
                                </template>
                            </Column>
                        </DataTable>
                    </TabPanel>

                    <TabPanel :header="t('配件管理') + ' (' + mgmtData.parts.length + ')'">
                        <DataTable :value="mgmtData.parts" :loading="loading" stripedRows paginator :rows="20"
                            :rowsPerPageOptions="[10, 20, 50, 100]" responsiveLayout="stack" breakpoint="960px"
                            class="responsive-table" :emptyMessage="t('暂无数据')"
                            :key="'mgmt-parts-' + mgmtTableVersion"
                            paginatorTemplate="FirstPageLink PrevPageLink PageLinks NextPageLink LastPageLink RowsPerPageDropdown CurrentPageReport"
                            :currentPageReportTemplate="t('显示 {first} 至 {last} 条，共 {totalRecords} 条')">
                            <Column field="owner_name" header="用户" sortable></Column>
                            <Column field="plate_number" header="车辆" sortable></Column>
                            <Column field="name" header="配件名" sortable></Column>
                            <Column field="part_number" header="配件编号" sortable></Column>
                            <Column field="quantity" header="数量" sortable></Column>
                            <Column field="price" header="总价" sortable>
                                <template #body="slotProps">{{ formatCurrency(slotProps.data.price) }}</template>
                            </Column>
                            <Column field="installed_date" header="安装日期" sortable>
                                <template #body="slotProps">{{ formatDate(slotProps.data.installed_date) }}</template>
                            </Column>
                            <Column field="status" header="状态" sortable>
                                <template #body="slotProps">
                                    <Tag :value="getPartStatusLabel(slotProps.data.status)"
                                        :severity="getPartStatusSeverity(slotProps.data.status)" />
                                </template>
                            </Column>
                            <Column header="操作" style="width: 100px">
                                <template #body="slotProps">
                                    <Button icon="pi pi-pencil" text rounded v-tooltip.top="t('编辑')"
                                        @click="editMgmtItem('part', slotProps.data)" />
                                    <Button icon="pi pi-trash" text rounded severity="danger"
                                        v-tooltip.top="t('删除')" @click="deleteMgmtItem('part', slotProps.data.id)" />
                                </template>
                            </Column>
                        </DataTable>
                    </TabPanel>
                </TabView>
            </TabPanel>

            <!-- 附件管理 -->
            <TabPanel header="附件管理">
                <div class="mb-4 flex flex-column md:flex-row md:justify-content-between md:align-items-center gap-3">
                    <h2 class="m-0">上传文件管理</h2>
                    <div class="flex flex-wrap gap-2 align-items-center">
                        <span class="text-sm text-600">共 {{ attachments.length }} 个文件</span>
                        <Checkbox v-model="attachmentsOnlyUnused" :binary="true" inputId="attOnlyUnused" />
                        <label for="attOnlyUnused" style="display: inline; margin-bottom: 0">仅显示未使用文件</label>
                        <Button icon="pi pi-refresh" rounded text @click="loadAttachments" />
                    </div>
                </div>
                <DataTable :value="filteredAttachments" :loading="loading" stripedRows paginator :rows="10"
                    responsiveLayout="stack" breakpoint="960px" class="responsive-table">
                    <Column field="type_label" header="类型" sortable></Column>
                    <Column field="original_name" header="文件名" sortable>
                        <template #body="slotProps">
                            <a v-if="slotProps.data.file_exists" :href="slotProps.data.url" target="_blank"
                                rel="noopener" class="text-primary"
                                style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 240px; display: inline-block">
                                {{ slotProps.data.original_name || slotProps.data.stored_name }}
                            </a>
                            <span v-else class="text-500 text-sm">
                                {{ slotProps.data.original_name || slotProps.data.stored_name }}
                            </span>
                        </template>
                    </Column>
                    <Column field="uploader_name" header="上传用户" sortable></Column>
                    <Column field="size" header="大小" sortable>
                        <template #body="slotProps">{{ formatFileSize(slotProps.data.size) }}</template>
                    </Column>
                    <Column field="created_at" header="上传时间" sortable>
                        <template #body="slotProps">{{ formatDateTime(slotProps.data.created_at) }}</template>
                    </Column>
                    <Column header="使用状态">
                        <template #body="slotProps">
                            <div class="flex flex-column gap-1">
                                <Tag :value="slotProps.data.used ? '已使用' : '未使用'"
                                    :severity="slotProps.data.used ? 'success' : 'danger'" />
                                <Tag v-if="!slotProps.data.file_exists" value="文件缺失" severity="warning" class="mt-1" />
                            </div>
                        </template>
                    </Column>
                    <Column header="关联项目">
                        <template #body="slotProps">
                            <span v-if="slotProps.data.project_label" class="text-sm">{{ slotProps.data.project_label }}</span>
                            <span v-else class="text-500 text-sm">—</span>
                        </template>
                    </Column>
                    <Column header="操作">
                        <template #body="slotProps">
                            <Button icon="pi pi-trash" text rounded severity="danger"
                                @click="deleteAttachment(slotProps.data)" />
                        </template>
                    </Column>
                </DataTable>
            </TabPanel>

            <!-- 审计与日志 (原 276) -->
            <TabPanel header="审计与日志">
                <DataTable :value="loginLogs" :loading="loading" stripedRows paginator :rows="20"
                    responsiveLayout="stack" breakpoint="960px" class="responsive-table">
                    <Column field="attempt_time" header="时间" sortable>
                        <template #body="slotProps">
                            {{ formatDateTime(slotProps.data.attempt_time) }}
                        </template>
                    </Column>
                    <Column field="username" header="用户名" sortable></Column>
                    <Column field="ip_address" header="IP 地址" sortable></Column>
                    <Column field="success" header="结果" sortable>
                        <template #body="slotProps">
                            <Tag :value="slotProps.data.success ? '成功' : '失败'"
                                :severity="slotProps.data.success ? 'success' : 'danger'" />
                        </template>
                    </Column>
                </DataTable>
            </TabPanel>

            <!-- 5. 地点管理 -->
            <TabPanel header="地点管理">
                <div class="mb-3 flex justify-content-between align-items-center">
                    <h2 class="m-0">油站 / 维修点管理</h2>
                    <div class="flex gap-2">
                        <Dropdown v-model="locationTypeFilter"
                            :options="[{label:'全部', value:null},{label:'油站', value:'station'},{label:'维修点', value:'shop'}]"
                            optionLabel="label" optionValue="value" placeholder="筛选类型" class="w-10rem" />
                        <Button icon="pi pi-refresh" rounded text @click="loadAdminLocations" />
                    </div>
                </div>
                <DataTable :value="filteredLocations" :loading="loading" stripedRows paginator :rows="20"
                    :rowsPerPageOptions="[10, 20, 50]"
                    paginatorTemplate="FirstPageLink PrevPageLink PageLinks NextPageLink LastPageLink RowsPerPageDropdown CurrentPageReport"
                    currentPageReportTemplate="共 {totalRecords} 条，第 {first}-{last} 条"
                    responsiveLayout="stack" breakpoint="960px" class="responsive-table">
                    <Column field="id" header="ID" sortable style="width:60px"></Column>
                    <Column field="name" header="名称" sortable></Column>
                    <Column field="type" header="类型" sortable>
                        <template #body="slotProps">
                            <Tag
                                :value="slotProps.data.type === 'station' ? '油站' : slotProps.data.type === 'shop' ? '维修点' : slotProps.data.type"
                                :severity="slotProps.data.type === 'station' ? 'info' : 'warning'" />
                        </template>
                    </Column>
                    <Column field="address" header="地址" sortable></Column>
                    <Column field="latitude" header="纬度" sortable></Column>
                    <Column field="longitude" header="经度" sortable></Column>
                    <Column field="usage_count" header="使用次数" sortable></Column>
                    <Column header="操作" style="width:100px">
                        <template #body="slotProps">
                            <div class="flex gap-2">
                                <Button icon="pi pi-pencil" rounded text @click="editLocation(slotProps.data)" />
                                <Button icon="pi pi-trash" rounded text severity="danger"
                                    @click="deleteLocation(slotProps.data.id)" />
                            </div>
                        </template>
                    </Column>
                </DataTable>
            </TabPanel>

            <!-- 6. 会员审核 (VIP ONLY) -->
            <TabPanel header="会员审核" v-if="siteStore.state.hasVip">
                <component :is="'VipMembershipAudit'" />
            </TabPanel>

            <!-- 7. 爱发电配置 (VIP ONLY) -->
            <TabPanel header="爱发电配置" v-if="siteStore.state.hasVip">
                <component :is="'VipAfdianConfig'" />
            </TabPanel>

            <!-- 8. 兑换码管理 (VIP ONLY) -->
            <TabPanel header="兑换码管理" v-if="siteStore.state.hasVip">
                <component :is="'VipRedemptionManager'" />
            </TabPanel>
        </TabView>

        <!-- 用户编辑/创建对话框 -->
        <Dialog :visible="userDialog" @update:visible="userDialog = $event" :header="userForm.id ? '编辑用户' : '新建用户'"
            :modal="true" :breakpoints="{ '960px': '75vw', '640px': '90vw' }" style="width: 400px">
            <div class="field mb-3" v-if="!userForm.id">
                <label>用户名 *</label>
                <InputText v-model="userForm.username" class="w-full" />
            </div>
            <div class="field mb-3" v-if="!userForm.id">
                <label>初始密码 *</label>
                <InputText v-model="userForm.password" type="password" class="w-full" />
            </div>
            <div class="field mb-3">
                <label>昵称</label>
                <InputText v-model="userForm.nickname" class="w-full" />
            </div>
            <div class="field mb-3">
                <label>邮箱</label>
                <InputText v-model="userForm.email" class="w-full" />
            </div>
            <div class="field mb-3">
                <label>角色</label>
                <Dropdown v-model="userForm.role" :options="['admin', 'user']" class="w-full" />
            </div>
            <div class="field-checkbox mb-3">
                <Checkbox v-model="userForm.is_verified" :binary="true" />
                <label class="ml-2">标记为已验证邮箱</label>
            </div>

            <component :is="'VipUserEditorExtra'" v-if="siteStore.state.hasVip" :tier="userForm.vip_tier"
                :expiry="userForm.vip_expiry" @update:tier="userForm.vip_tier = $event"
                @update:expiry="userForm.vip_expiry = $event" />
            <template #footer>
                <Button label="取消" text @click="userDialog = false" />
                <Button label="保存" @click="saveUser" :loading="saving" />
            </template>
        </Dialog>

        <!-- 站点编辑对话框 -->
        <Dialog :visible="locationDialog" @update:visible="locationDialog = $event" header="编辑位置站点" :modal="true"
            :breakpoints="{ '960px': '85vw', '640px': '95vw' }" style="width: 450px">
            <div class="field mb-3">
                <label>名称</label>
                <InputText v-model="locationForm.name" class="w-full" />
            </div>
            <div class="field mb-3">
                <label>类型</label>
                <Dropdown v-model="locationForm.type" :options="['station', 'shop']" class="w-full" />
            </div>
            <div class="field mb-3">
                <label>地址</label>
                <InputText v-model="locationForm.address" class="w-full" />
            </div>
            <div class="field mb-3">
                <label>纬度</label>
                <InputNumber v-model="locationForm.latitude" :minFractionDigits="6" :maxFractionDigits="7"
                    class="w-full" />
            </div>
            <div class="field mb-3">
                <label>经度</label>
                <InputNumber v-model="locationForm.longitude" :minFractionDigits="6" :maxFractionDigits="7"
                    class="w-full" />
            </div>
            <template #footer>
                <Button label="取消" text @click="locationDialog = false" />
                <Button label="保存" @click="saveLocation" />
            </template>
        </Dialog>

        <!-- 通用管理项编辑对话框 (车辆) -->
        <Dialog :visible="mgmtDialogs.vehicle" @update:visible="mgmtDialogs.vehicle = $event" header="编辑车辆"
            :modal="true" :breakpoints="{ '960px': '85vw', '640px': '95vw' }" style="width: 600px">
            <div style="max-height: 70vh; overflow-y: auto; padding-right: 0.25rem;">
                <div class="formgrid grid">
                    <div class="field mb-3 col-12 md:col-6"><label>牌号</label>
                        <InputText v-model="mgmtForm.plate_number" class="w-full" />
                    </div>
                    <div class="field mb-3 col-12 md:col-6">
                        <label>动力类型</label>
                        <Dropdown v-model="mgmtForm.power_type" :options="['fuel', 'electric', 'hybrid']" class="w-full" />
                    </div>
                    <div class="field mb-3 col-12 md:col-6"><label>品牌</label>
                        <InputText v-model="mgmtForm.brand" class="w-full" />
                    </div>
                    <div class="field mb-3 col-12 md:col-6"><label>型号</label>
                        <InputText v-model="mgmtForm.model" class="w-full" />
                    </div>
                    <div class="field mb-3 col-12 md:col-6"><label>年份</label>
                        <InputNumber v-model="mgmtForm.year" :useGrouping="false" class="w-full" />
                    </div>
                    <div class="field mb-3 col-12 md:col-6"><label>车身颜色</label>
                        <InputText v-model="mgmtForm.color" class="w-full" />
                    </div>
                    <div class="field mb-3 col-12 md:col-6"><label>车架号 (VIN)</label>
                        <InputText v-model="mgmtForm.vin" class="w-full" maxlength="17" />
                    </div>
                    <div class="field mb-3 col-12 md:col-6"><label>发动机号</label>
                        <InputText v-model="mgmtForm.engine_number" class="w-full" />
                    </div>
                    <div class="field mb-3 col-12 md:col-6"><label>初登日期</label>
                        <Calendar v-model="mgmtForm.registration_date" class="w-full" dateFormat="yy-mm-dd" showIcon />
                    </div>
                    <div class="field mb-3 col-12 md:col-6">
                        <label>使用性质</label>
                        <Dropdown v-model="mgmtForm.usage_nature" :options="vehicleUsageNatureOptions" class="w-full" />
                    </div>
                    <div class="field mb-3 col-12 md:col-6"><label>排量 (L)</label>
                        <InputNumber v-model="mgmtForm.displacement" class="w-full" :min="0" :minFractionDigits="1" :maxFractionDigits="2" />
                    </div>
                    <div class="field mb-3 col-12 md:col-6"><label>核定载客人数</label>
                        <InputNumber v-model="mgmtForm.seats" class="w-full" :min="1" :max="100" />
                    </div>
                    <div class="field mb-3 col-12 md:col-6"><label>购车价格 / 新车购置价 (元)</label>
                        <InputNumber v-model="mgmtForm.purchase_price" class="w-full" :min="0" :maxFractionDigits="2" />
                    </div>
                    <div class="field mb-3 col-12 md:col-6"><label>里程 (km)</label>
                        <InputNumber v-model="mgmtForm.current_mileage" class="w-full" />
                    </div>
                    <div class="field mb-3 col-12 md:col-6"><label>购车时间</label>
                        <Calendar v-model="mgmtForm.purchase_date" class="w-full" dateFormat="yy-mm-dd" showIcon />
                    </div>
                </div>
                <div class="field mb-3">
                    <div class="flex align-items-center gap-2">
                        <Checkbox v-model="mgmtForm.has_car_loan" :binary="true" inputId="admin_vehicle_has_loan" />
                        <label for="admin_vehicle_has_loan" style="margin: 0; font-weight: 600;">有车贷</label>
                    </div>
                </div>
                <div v-if="mgmtForm.has_car_loan" class="formgrid grid">
                    <div class="field mb-3 col-12 md:col-6"><label>车贷总期数</label>
                        <InputNumber v-model="mgmtForm.loan_periods" class="w-full" :min="1" :max="600" />
                    </div>
                    <div class="field mb-3 col-12 md:col-6"><label>每期还款 (元)</label>
                        <InputNumber v-model="mgmtForm.loan_monthly_payment" class="w-full" :min="0" :maxFractionDigits="2" />
                    </div>
                </div>
                <div class="field mb-3"><label>说明</label>
                    <Textarea v-model="mgmtForm.description" rows="2" class="w-full" />
                </div>
            </div>
            <template #footer>
                <Button label="取消" text @click="mgmtDialogs.vehicle = false" />
                <Button label="保存" @click="saveMgmtItem('vehicle')" />
            </template>
        </Dialog>

        <!-- 通用管理项编辑对话框 (能耗) -->
        <Dialog :visible="mgmtDialogs.energy" @update:visible="mgmtDialogs.energy = $event" header="编辑能耗记录"
            :modal="true" :breakpoints="{ '960px': '85vw', '640px': '95vw' }" style="width: 450px">
            <div class="field mb-3"><label>日期</label>
                <Calendar v-model="mgmtForm.log_date" class="w-full" dateFormat="yy-mm-dd" showTime hourFormat="24" />
            </div>
            <div class="field mb-3"><label>里程 (km)</label>
                <InputNumber v-model="mgmtForm.mileage" class="w-full" />
            </div>
            <div class="field mb-3">
                <label>类型</label>
                <Dropdown v-model="mgmtForm.energy_type" :options="['fuel', 'electric']" class="w-full" />
            </div>
            <div class="field mb-3" v-if="mgmtForm.energy_type === 'fuel'">
                <label>油品种类</label>
                <Dropdown v-model="mgmtForm.fuel_type" :options="fuelTypeOptions" optionLabel="label"
                    optionValue="value" class="w-full" placeholder="选择油品" />
            </div>
            <div class="field mb-3"><label>数量 (L/kWh)</label>
                <InputNumber v-model="mgmtForm.amount" class="w-full" :minFractionDigits="2" />
            </div>
            <div class="field mb-3"><label>单价 (元)</label>
                <InputNumber v-model="mgmtForm.unit_price" class="w-full" :minFractionDigits="2" />
            </div>
            <div class="field mb-3"><label>总计 (元)</label>
                <InputNumber v-model="mgmtForm.cost" class="w-full" :minFractionDigits="2" />
            </div>
            <div class="field mb-3 flex gap-3 flex-wrap align-items-center">
                <div class="flex align-items-center">
                    <Checkbox v-model="mgmtForm.is_full" :binary="true" inputId="admin_is_full" />
                    <label for="admin_is_full" class="ml-2">加满</label>
                </div>
                <div class="flex align-items-center">
                    <Checkbox v-model="mgmtForm.is_reset_step" :binary="true" inputId="admin_is_reset" />
                    <label for="admin_is_reset" class="ml-2">重置起点(借出/漏记)</label>
                </div>
                <div class="flex align-items-center">
                    <Checkbox v-model="mgmtForm.is_lent" :binary="true" inputId="admin_is_lent" />
                    <label for="admin_is_lent" class="ml-2">他人借出</label>
                </div>
            </div>
            <div class="field mb-3" v-if="mgmtForm.is_lent">
                <label>借车人 / 备注</label>
                <InputText v-model="mgmtForm.lent_to" class="w-full" placeholder="借出对象" />
            </div>
            <div class="field mb-3"><label>位置</label>
                <InputText v-model="mgmtForm.location_name" class="w-full" />
            </div>
            <template #footer>
                <Button label="取消" text @click="mgmtDialogs.energy = false" />
                <Button label="保存" @click="saveMgmtItem('energy')" />
            </template>
        </Dialog>

        <!-- 通用管理项编辑对话框 (保养) -->
        <Dialog :visible="mgmtDialogs.maintenance" @update:visible="mgmtDialogs.maintenance = $event" header="编辑保养记录"
            :modal="true" :breakpoints="{ '960px': '85vw', '640px': '95vw' }" style="width: 450px">
            <div class="field mb-3"><label>日期</label>
                <Calendar v-model="mgmtForm.maintenance_date" class="w-full" dateFormat="yy-mm-dd" />
            </div>
            <div class="field mb-3"><label>里程 (km)</label>
                <InputNumber v-model="mgmtForm.mileage" class="w-full" />
            </div>
            <div class="field mb-3"><label>描述</label>
                <InputText v-model="mgmtForm.description" class="w-full" />
            </div>
            <div class="field mb-3"><label>金额 (元)</label>
                <InputNumber v-model="mgmtForm.cost" class="w-full" :minFractionDigits="2" />
            </div>
            <template #footer>
                <Button label="取消" text @click="mgmtDialogs.maintenance = false" />
                <Button label="保存" @click="saveMgmtItem('maintenance')" />
            </template>
        </Dialog>

        <!-- 汽车美容/洗车记录编辑对话框 -->
        <Dialog :visible="mgmtDialogs.carCare" @update:visible="mgmtDialogs.carCare = $event" header="编辑汽车美容/洗车记录"
            :modal="true" :breakpoints="{ '960px': '85vw', '640px': '95vw' }" style="width: 450px">
            <div class="field mb-3"><label>日期</label>
                <Calendar v-model="mgmtForm.care_date" class="w-full" dateFormat="yy-mm-dd" showTime hourFormat="24" />
            </div>
            <div class="field mb-3"><label>里程 (km)</label>
                <InputNumber v-model="mgmtForm.mileage" class="w-full" />
            </div>
            <div class="field mb-3"><label>服务类型</label>
                <AutoComplete v-model="mgmtCarCareTypeText" :suggestions="mgmtCarCareTypeSuggestions"
                    @complete="searchMgmtCarCareTypes" dropdown :minLength="0" :forceSelection="false"
                    placeholder="选择或输入服务类型" class="w-full" />
            </div>
            <div class="field mb-3"><label>服务门店</label>
                <InputText v-model="mgmtForm.service_provider" class="w-full" />
            </div>
            <div class="field mb-3"><label>项目描述</label>
                <InputText v-model="mgmtForm.description" class="w-full" />
            </div>
            <div class="field mb-3"><label>金额 (元)</label>
                <InputNumber v-model="mgmtForm.cost" class="w-full" :minFractionDigits="2" />
            </div>
            <div class="field mb-3"><label>地点</label>
                <InputText v-model="mgmtForm.location_name" class="w-full" />
            </div>
            <template #footer>
                <Button label="取消" text @click="mgmtDialogs.carCare = false" />
                <Button label="保存" @click="saveMgmtItem('carCare')" />
            </template>
        </Dialog>

        <!-- 配件编辑对话框 -->
        <Dialog :visible="mgmtDialogs.part" @update:visible="mgmtDialogs.part = $event" header="编辑配件信息" :modal="true"
            :breakpoints="{ '960px': '85vw', '640px': '95vw' }" style="width: 450px">
            <div class="field mb-3"><label>配件名称</label>
                <InputText v-model="mgmtForm.name" class="w-full" />
            </div>
            <div class="field mb-3"><label>配件编号</label>
                <InputText v-model="mgmtForm.part_number" class="w-full" />
            </div>
            <div class="field mb-3"><label>状态</label>
                <Dropdown v-model="mgmtForm.status" :options="['normal', 'warning', 'critical']" class="w-full" />
            </div>
            <template #footer>
                <Button label="取消" text @click="mgmtDialogs.part = false" />
                <Button label="保存" @click="saveMgmtItem('part')" />
            </template>
        </Dialog>

        <!-- 密码重置显示对话框 -->
        <Dialog :visible="showGeneratedPwd" @update:visible="showGeneratedPwd = $event" header="密码已重置" :modal="true"
            style="width: 400px">
            <div class="text-center py-4">
                <p>该用户的新密码已生成：</p>
                <div class="text-2xl font-bold p-3 surface-200 border-round mb-4 select-all">
                    {{ generatedPwd }}
                </div>
                <p class="text-sm text-600">请告知用户此密码，用户登录后可自行修改。</p>
                <Button label="确定" @click="showGeneratedPwd = false" class="w-full mt-3" />
            </div>
        </Dialog>

        <!-- 审核备注弹窗 (New) -->
        <Dialog :visible="verifyDialog" @update:visible="verifyDialog = $event" header="会员申请审核" :modal="true"
            style="width: 400px">
            <div class="p-field mt-2">
                <label class="block mb-2 font-bold">审核意见 (可选):</label>
                <Textarea v-model="verifyNote" rows="3" class="w-full" placeholder="输入驳回理由或备注信息" />
            </div>
            <template #footer>
                <Button label="取消" text @click="verifyDialog = false" />
                <Button :label="verifyAction === 'approved' ? '批准申请' : '确认驳回'"
                    :severity="verifyAction === 'approved' ? 'success' : 'danger'" @click="confirmVerify"
                    :loading="verifying" />
            </template>
        </Dialog>
    </div>
</template>

<script setup>
import PageHeader from '../components/PageHeader.vue'
import { ref, onMounted, computed, watch } from 'vue'
import api, { adminAPI, systemAPI } from '../api'
import { useToast } from 'primevue/usetoast'
import TabView from 'primevue/tabview'
import TabPanel from 'primevue/tabpanel'
import AutoComplete from 'primevue/autocomplete'
import { useSiteStore } from '../utils/siteStore'
import { formatDate as fmtDate, formatDateTime as fmtDateTime, parseLocalDate, toLocalDateString } from '../utils/date'
import { useI18n } from '../i18n'

const siteStore = useSiteStore()

const toast = useToast()
const { t } = useI18n()
const activeTab = ref(0)
const loading = ref(false)
const saving = ref(false)

const users = ref([])
const loginLogs = ref([])
const attachments = ref([])
const attachmentsOnlyUnused = ref(false)
const smtpConfig = ref({})
const mgmtData = ref({
    vehicles: [],
    energy: [],
    maintenance: [],
    carCare: [],
    parts: []
})
const fuelTypeOptions = [
    { label: '92号汽油', value: '92号汽油' },
    { label: '95号汽油', value: '95号汽油' },
    { label: '98号汽油', value: '98号汽油' },
    { label: '89号汽油', value: '89号汽油' },
    { label: '0号柴油', value: '0号柴油' },
    { label: '-10号柴油', value: '-10号柴油' },
    { label: '-20号柴油', value: '-20号柴油' },
    { label: '-35号柴油', value: '-35号柴油' }
]
const carCareTypeOptions = [
    { label: '洗车', value: 'wash' },
    { label: '精洗/美容', value: 'detailing' },
    { label: '打蜡', value: 'wax' },
    { label: '内饰清洁', value: 'interior' },
    { label: '镀晶/贴膜', value: 'coating' },
    { label: '其他', value: 'other' }
]
const vehicleUsageNatureOptions = ['非营运', '营运', '租赁', '公务', '其他']
const mgmtVehicles = ref([])
// 站点品牌
const siteBranding = ref({
    site_name: '',
    site_description: '',
    allow_registration: true,
    debug_mode: false,
    email_verification_enabled: false,
    website_analytics: '',
    footer_copyright: ''
})
const uploadingIcon = ref(false)
const savingBranding = ref(false)
const iconInput = ref(null)

const loadBranding = async () => {
    await Promise.all([
        siteStore.fetchConfig(),
        siteStore.fetchPrivateConfig()
    ])
    siteBranding.value = {
        site_name: siteStore.state.siteName,
        site_description: siteStore.state.siteDescription,
        allow_registration: siteStore.state.allowRegistration,
        debug_mode: siteStore.state.debugMode,
        email_verification_enabled: siteStore.state.emailVerificationEnabled,
        website_analytics: siteStore.state.websiteAnalytics,
        footer_copyright: siteStore.state.footerCopyright
    }
}

// 监听 siteStore 的加载状态，确保在数据加载后更新表单
watch(() => siteStore.state.loading, (isLoading) => {
    if (!isLoading && activeTab.value === 0) {
        siteBranding.value = {
            site_name: siteStore.state.siteName,
            site_description: siteStore.state.siteDescription,
            allow_registration: siteStore.state.allowRegistration,
            debug_mode: siteStore.state.debugMode,
            email_verification_enabled: siteStore.state.emailVerificationEnabled,
            website_analytics: siteStore.state.websiteAnalytics,
            footer_copyright: siteStore.state.footerCopyright
        }
    }
})

const onIconFileSelect = async (event) => {
    const file = event.target.files[0]
    if (!file) return

    const formData = new FormData()
    formData.append('icon', file)

    uploadingIcon.value = true
    try {
        const res = await systemAPI.uploadIcon(formData)
        if (res.success) {
            siteStore.setSiteIcon(res.data.url)
            toast.add({ severity: 'success', summary: '成功', detail: '图标已上传' })
        }
    } catch (e) {
        toast.add({ severity: 'error', summary: '错误', detail: '上传失败: ' + (e.message || '未知错误') })
    } finally {
        uploadingIcon.value = false
        if (iconInput.value) iconInput.value.value = ''
    }
}

const saveBranding = async () => {
    savingBranding.value = true
    try {
        await siteStore.updateConfig(siteBranding.value)
        toast.add({ severity: 'success', summary: '成功', detail: '站点设置已保存' })
    } catch (e) {
        toast.add({ severity: 'error', summary: '错误', detail: '保存失败' })
    } finally {
        savingBranding.value = false
    }
}
const mgmtFilters = ref({
    user_id: null,
    vehicle_id: null,
    q: '',
    dateRange: null
})
const mgmtTab = ref(0)
const mgmtTableVersion = ref(0)
const mgmtStats = computed(() => [
    { key: 'vehicles', label: '车辆列表', value: mgmtData.value.vehicles.length, icon: 'pi pi-car', tone: 'blue', tab: 0 },
    { key: 'energy', label: '能耗记录', value: mgmtData.value.energy.length, icon: 'pi pi-bolt', tone: 'green', tab: 1 },
    { key: 'maintenance', label: '保养维修', value: mgmtData.value.maintenance.length, icon: 'pi pi-wrench', tone: 'orange', tab: 2 },
    { key: 'carCare', label: '汽车美容/洗车', value: mgmtData.value.carCare.length, icon: 'pi pi-star', tone: 'red', tab: 3 },
    { key: 'parts', label: '配件管理', value: mgmtData.value.parts.length, icon: 'pi pi-box', tone: 'purple', tab: 4 }
])
const mgmtTotal = computed(() => mgmtStats.value.reduce((sum, stat) => sum + stat.value, 0))
const hasMgmtFilters = computed(() => {
    const filters = mgmtFilters.value
    return Boolean(filters.user_id || filters.vehicle_id || (filters.q && filters.q.trim()) || filters.dateRange?.[0])
})
const mgmtDialogs = ref({
    vehicle: false,
    energy: false,
    maintenance: false,
    carCare: false,
    part: false
})
const mgmtForm = ref({})
const adminLocations = ref([])

// 站点表单
const locationDialog = ref(false)
const locationForm = ref({})
const locationTypeFilter = ref(null)
const filteredLocations = computed(() => {
    if (!locationTypeFilter.value) return adminLocations.value
    return adminLocations.value.filter(l => l.type === locationTypeFilter.value)
})

// 用户表单
const userDialog = ref(false)
const userForm = ref({})

// 密码重置
const showGeneratedPwd = ref(false)
const generatedPwd = ref('')

const smtpSecure = computed({
    get: () => smtpConfig.value.smtp_secure === 'true',
    set: (val) => smtpConfig.value.smtp_secure = val ? 'true' : 'false'
})

const userSearch = ref('')
const filteredUsers = computed(() => {
    if (!userSearch.value) return users.value
    const s = userSearch.value.toLowerCase()
    return users.value.filter(u =>
        u.username.toLowerCase().includes(s) ||
        (u.nickname && u.nickname.toLowerCase().includes(s))
    )
})

const getVipTierLabel = (tier) => {
    const labels = {
        'ordinary': '普通用户',
        'advanced': '精英会员',
        'premium': '高级会员'
    };
    return labels[tier] || tier;
};

const loadUsers = async () => {
    loading.value = true
    try {
        const res = await adminAPI.getUsers()
        if (res.success) users.value = res.data
    } catch (e) {
        toast.add({ severity: 'error', summary: '加载失败', detail: '用户列表加载失败', life: 3000 })
    } finally {
        loading.value = false
    }
}

const loadLogs = async () => {
    try {
        const res = await adminAPI.getLoginLogs()
        if (res.success) loginLogs.value = res.data
    } catch (e) { }
}

const filteredAttachments = computed(() => {
    if (!attachmentsOnlyUnused.value) return attachments.value
    return attachments.value.filter(a => !a.used)
})

const loadAttachments = async () => {
    loading.value = true
    try {
        const res = await adminAPI.getAttachments()
        if (res.success) attachments.value = res.data
    } catch (e) {
        toast.add({ severity: 'error', summary: '加载失败', detail: '附件列表加载失败', life: 3000 })
    } finally {
        loading.value = false
    }
}

const deleteAttachment = async (item) => {
    if (!confirm(`确定要删除文件 "${item.original_name || item.stored_name}" 吗？`)) return
    try {
        const res = await adminAPI.deleteAttachment({ id: item.id, url: item.url })
        if (res.success) {
            toast.add({ severity: 'success', summary: '成功', detail: '文件已删除', life: 3000 })
            loadAttachments()
        }
    } catch (e) {
        toast.add({ severity: 'error', summary: '错误', detail: (e && e.message) || '删除失败', life: 4000 })
    }
}

const formatFileSize = (bytes) => {
    if (!bytes && bytes !== 0) return ''
    if (bytes < 1024) return bytes + ' B'
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB'
    return (bytes / 1024 / 1024).toFixed(2) + ' MB'
}

const loadSmtp = async () => {
    try {
        const res = await adminAPI.getSmtpConfig()
        if (res.success) smtpConfig.value = res.data
    } catch (e) { }
}

const buildMgmtParams = () => {
    const filters = mgmtFilters.value
    const params = {}
    if (filters.user_id) params.user_id = filters.user_id
    if (filters.vehicle_id) params.vehicle_id = filters.vehicle_id
    if (filters.q && filters.q.trim()) params.q = filters.q.trim()
    if (filters.dateRange?.[0]) params.start_date = toLocalDateString(filters.dateRange[0])
    if (filters.dateRange?.[1]) params.end_date = toLocalDateString(filters.dateRange[1])
    return params
}

const loadMgmtRecords = async () => {
    loading.value = true
    try {
        const params = buildMgmtParams()
        const [vRes, eRes, mRes, cRes, pRes] = await Promise.all([
            adminAPI.getAllVehicles(params),
            adminAPI.getAllEnergy(params),
            adminAPI.getAllMaintenance(params),
            adminAPI.getAllCarCare(params),
            adminAPI.getAllParts(params)
        ])
        if (vRes.success) mgmtData.value.vehicles = vRes.data
        if (eRes.success) mgmtData.value.energy = eRes.data
        if (mRes.success) mgmtData.value.maintenance = mRes.data
        if (cRes.success) mgmtData.value.carCare = cRes.data
        if (pRes.success) mgmtData.value.parts = pRes.data
        mgmtTableVersion.value++
    } catch (e) {
        toast.add({ severity: 'error', summary: '加载失败', detail: '数据加载失败' })
    } finally {
        loading.value = false
    }
}

const applyMgmtFilters = () => {
    loadMgmtRecords()
}

const resetMgmtFilters = () => {
    mgmtFilters.value = {
        user_id: null,
        vehicle_id: null,
        q: '',
        dateRange: null
    }
    loadMgmtVehicles()
    loadMgmtRecords()
}

const loadMgmtVehicles = async (userId = null) => {
    const res = await adminAPI.getAllVehicles(userId ? { user_id: userId } : {})
    if (res.success) mgmtVehicles.value = res.data
}

const onMgmtFilterChange = async () => {
    mgmtFilters.value.vehicle_id = null
    await loadMgmtVehicles(mgmtFilters.value.user_id)
    await loadMgmtRecords()
}

const editMgmtItem = (type, item) => {
    mgmtForm.value = { ...item }
    if (mgmtForm.value.log_date) mgmtForm.value.log_date = parseLocalDate(mgmtForm.value.log_date)
    if (mgmtForm.value.maintenance_date) mgmtForm.value.maintenance_date = parseLocalDate(mgmtForm.value.maintenance_date)
    if (mgmtForm.value.care_date) mgmtForm.value.care_date = parseLocalDate(mgmtForm.value.care_date)
    if (mgmtForm.value.buy_date) mgmtForm.value.buy_date = parseLocalDate(mgmtForm.value.buy_date)
    if (mgmtForm.value.registration_date) mgmtForm.value.registration_date = parseLocalDate(mgmtForm.value.registration_date)
    if (type === 'energy') {
        mgmtForm.value.is_full = mgmtForm.value.is_full === 1 || mgmtForm.value.is_full === true
        mgmtForm.value.is_reset_step = mgmtForm.value.is_reset_step === 1 || mgmtForm.value.is_reset_step === true
        mgmtForm.value.is_lent = mgmtForm.value.is_lent === 1 || mgmtForm.value.is_lent === true
    }
    if (type === 'vehicle') {
        mgmtForm.value.has_car_loan = mgmtForm.value.has_car_loan === 1 || mgmtForm.value.has_car_loan === true || mgmtForm.value.has_car_loan === '1'
    }
    mgmtDialogs.value[type] = true
}

const saveMgmtItem = async (type) => {
    try {
        let res
        const id = mgmtForm.value.id
        if (type === 'vehicle') {
            mgmtForm.value.purchase_date = toLocalDateString(mgmtForm.value.purchase_date)
            mgmtForm.value.registration_date = toLocalDateString(mgmtForm.value.registration_date)
            res = await adminAPI.updateVehicle(id, mgmtForm.value)
        }
        else if (type === 'energy') res = await adminAPI.updateEnergy(id, mgmtForm.value)
        else if (type === 'maintenance') res = await adminAPI.updateMaintenance(id, mgmtForm.value)
        else if (type === 'carCare') res = await adminAPI.updateCarCare(id, mgmtForm.value)
        else if (type === 'part') res = await adminAPI.updatePart(id, mgmtForm.value)

        if (res.success) {
            toast.add({ severity: 'success', summary: '成功', detail: '操作已完成' })
            mgmtDialogs.value[type] = false
            loadMgmtRecords()
        }
    } catch (e) {
        toast.add({ severity: 'error', summary: '错误', detail: '保存失败' })
    }
}

const deleteMgmtItem = async (type, id) => {
    if (!confirm('确定要删除此记录吗？')) return
    try {
        let res
        if (type === 'vehicle') res = await adminAPI.deleteVehicle(id)
        else if (type === 'energy') res = await adminAPI.deleteEnergy(id)
        else if (type === 'maintenance') res = await adminAPI.deleteMaintenance(id)
        else if (type === 'carCare') res = await adminAPI.deleteCarCare(id)
        else if (type === 'part') res = await adminAPI.deletePart(id)

        if (res.success) {
            toast.add({ severity: 'success', summary: '成功', detail: '已删除' })
            loadMgmtRecords()
        }
    } catch (e) {
        toast.add({ severity: 'error', summary: '错误', detail: '删除失败' })
    }
}

const loadAdminLocations = async () => {
    loading.value = true
    try {
        const res = await adminAPI.getLocations()
        if (res.success) adminLocations.value = res.data
    } catch (e) {
        toast.add({ severity: 'error', summary: '加载失败', detail: '站点列表加载失败' })
    } finally {
        loading.value = false
    }
}

const getWebhookUrl = () => {
    const key = siteBranding.value.afdian_webhook_key || '{API_KEY}';
    return window.location.origin + '/api/membership/webhook/afdian/' + key;
};

const generateWebhookKey = () => {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    let result = '';
    for (let i = 0; i < 32; i++) {
        result += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    siteBranding.value.afdian_webhook_key = result;
};

const editUser = (user) => {
    userForm.value = { ...user }
    userForm.value.is_verified = !!userForm.value.is_verified
    userForm.value.is_disabled = !!userForm.value.is_disabled
    if (userForm.value.vip_expiry) {
        userForm.value.vip_expiry = parseLocalDate(userForm.value.vip_expiry);
    }
    userDialog.value = true
}

const newUser = () => {
    userForm.value = { role: 'user', is_verified: true, is_disabled: false }
    userDialog.value = true
}

const saveUser = async () => {
    saving.value = true
    try {
        if (userForm.value.email) {
            const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
            if (!emailRegex.test(userForm.value.email)) {
                toast.add({ severity: 'warn', summary: '提示', detail: '邮箱格式不正确' })
                saving.value = false
                return
            }
        }
        let res
        if (userForm.value.id) {
            res = await adminAPI.updateUser(userForm.value.id, userForm.value)
        } else {
            res = await adminAPI.createUser(userForm.value)
        }

        if (res.success) {
            toast.add({ severity: 'success', summary: '成功', detail: res.message, life: 3000 })
            userDialog.value = false
            loadUsers()
        }
    } catch (e) {
        toast.add({ severity: 'error', summary: '操作失败', detail: e.message || '保存失败' })
    } finally {
        saving.value = false
    }
}

const toggleUserStatus = async (user) => {
    try {
        const newStatus = !user.is_disabled
        const res = await adminAPI.updateUser(user.id, { is_disabled: newStatus })
        if (res.success) {
            toast.add({ severity: 'success', summary: '成功', detail: `用户已${newStatus ? '禁用' : '启用'}`, life: 3000 })
            loadUsers()
        }
    } catch (e) {
        toast.add({ severity: 'error', summary: '错误', detail: e.message || '操作失败', life: 3000 })
    }
}

const confirmResetPwd = async (user) => {
    if (!confirm(`确定要重置用户 "${user.username}" 的密码吗？`)) return
    try {
        const res = await adminAPI.adminResetPassword(user.id)
        if (res.success) {
            generatedPwd.value = res.data.password
            showGeneratedPwd.value = true
        }
    } catch (e) {
        toast.add({ severity: 'error', summary: '错误', detail: '密码重置失败', life: 3000 })
    }
}

const saveSmtp = async () => {
    saving.value = true
    try {
        const res = await adminAPI.updateSmtpConfig(smtpConfig.value)
        if (res.success) {
            toast.add({ severity: 'success', summary: '成功', detail: 'SMTP 配置已保存', life: 3000 })
        }
    } catch (e) {
        toast.add({ severity: 'error', summary: '错误', detail: '保存失败', life: 3000 })
    } finally {
        saving.value = false
    }
}

const editLocation = (loc) => {
    locationForm.value = { ...loc }
    locationDialog.value = true
}

const saveLocation = async () => {
    try {
        const res = await adminAPI.updateLocation(locationForm.value.id, locationForm.value)
        if (res.success) {
            toast.add({ severity: 'success', summary: '成功', detail: '站点已更新' })
            locationDialog.value = false
            loadAdminLocations()
        }
    } catch (e) {
        toast.add({ severity: 'error', summary: '错误', detail: '保存失败' })
    }
}

const deleteLocation = async (id) => {
    if (!confirm('确定要删除此站点吗？')) return
    try {
        const res = await adminAPI.deleteLocation(id)
        if (res.success) {
            toast.add({ severity: 'success', summary: '成功', detail: '站点已删除' })
            loadAdminLocations()
        }
    } catch (e) {
        toast.add({ severity: 'error', summary: '错误', detail: '删除失败' })
    }
}

// Watch active tab to load data lazily
watch(activeTab, (idx) => {
    if (idx === 0) {
        loadBranding()
        loadSmtp()
    }
    if (idx === 1) loadUsers()
    if (idx === 2) {
        loadUsers()
        loadMgmtVehicles()
        loadMgmtRecords()
    }
    if (idx === 3) loadAttachments()
    if (idx === 4) loadLogs()
    if (idx === 5) loadAdminLocations()
})

const formatDate = fmtDate
const formatDateTime = fmtDateTime
const formatNumber = (value) => value === null || value === undefined || value === '' ? '-' : Number(value).toLocaleString()
const formatCurrency = (value) => value === null || value === undefined || value === ''
    ? '-'
    : '¥' + Number(value).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const getPowerTypeLabel = (type) => ({ fuel: t('燃油'), electric: t('纯电'), hybrid: t('混动') }[type] || type)
const getPowerTypeSeverity = (type) => ({ fuel: 'warning', electric: 'info', hybrid: 'success' }[type] || 'secondary')
const getEnergyTypeLabel = (type) => type === 'electric' ? t('纯电') : type === 'fuel' ? t('燃油') : type
const getCarCareTypeLabel = (type) => ({
    wash: t('洗车'), detailing: t('精洗/美容'), wax: t('打蜡'),
    interior: t('内饰清洁'), coating: t('镀晶/贴膜'), other: t('其他')
}[type] || type)
const getCarCareTypeSeverity = (type) => ({
    wash: 'info', detailing: 'success', wax: 'warning',
    interior: 'info', coating: 'success', other: 'secondary'
}[type] || 'info')

const mgmtCarCareTypeSuggestions = ref([])
const allMgmtCarCareTypeLabels = computed(() => {
    const labels = new Set(carCareTypeOptions.map(option => option.label))
    mgmtData.value.carCare.forEach(rec => {
        if (rec.service_type) labels.add(getCarCareTypeLabel(rec.service_type))
    })
    return Array.from(labels)
})
const mgmtCarCareTypeText = computed({
    get: () => {
        const type = mgmtForm.value.service_type
        return type === undefined || type === null ? '' : getCarCareTypeLabel(type)
    },
    set: (value) => {
        const raw = value === undefined || value === null ? '' : String(value)
        const trimmed = raw.trim()
        const matched = carCareTypeOptions.find(option => option.label === trimmed || option.value === trimmed)
        mgmtForm.value.service_type = matched ? matched.value : raw
    }
})
const searchMgmtCarCareTypes = (event) => {
    const query = String(event?.query || '').trim().toLowerCase()
    const labels = allMgmtCarCareTypeLabels.value
    mgmtCarCareTypeSuggestions.value = query
        ? labels.filter(label => label.toLowerCase().includes(query))
        : labels
}
const getPartStatusLabel = (status) => ({ normal: t('正常'), warning: t('即将需要更换'), critical: t('需要更换') }[status] || status)
const getPartStatusSeverity = (status) => ({ normal: 'success', warning: 'warning', critical: 'danger' }[status] || 'secondary')

onMounted(() => {
    loadBranding()
    loadSmtp()
})
</script>

<style scoped>
label {
    display: block;
    margin-bottom: 0.5rem;
    font-weight: 600;
}

.admin-data-overview {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 0.85rem;
    margin-bottom: 1rem;
}

.admin-data-stat {
    display: flex;
    align-items: center;
    gap: 0.8rem;
    min-width: 0;
    padding: 1rem 1.05rem;
    text-align: left;
    color: var(--cn-text);
    background: var(--cn-card);
    border: 1px solid var(--cn-border);
    border-radius: 14px;
    box-shadow: var(--cn-shadow);
    cursor: pointer;
    transition: transform 0.15s ease, border-color 0.15s ease, box-shadow 0.15s ease;
}

.admin-data-stat:hover {
    transform: translateY(-2px);
    border-color: var(--cn-border-strong);
    box-shadow: var(--cn-shadow-md);
}

.admin-data-stat.active {
    border-color: var(--cn-primary);
    box-shadow: var(--focus-ring);
}

.admin-data-stat-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 2.45rem;
    height: 2.45rem;
    flex: 0 0 auto;
    border-radius: 11px;
    font-size: 1rem;
}

.tone-blue .admin-data-stat-icon {
    background: rgba(37, 99, 235, 0.12);
    color: #2563eb;
}

.tone-green .admin-data-stat-icon {
    background: rgba(16, 185, 129, 0.12);
    color: #059669;
}

.tone-orange .admin-data-stat-icon {
    background: rgba(245, 158, 11, 0.14);
    color: #d97706;
}

.tone-purple .admin-data-stat-icon {
    background: rgba(139, 92, 246, 0.14);
    color: #7c3aed;
}

.tone-red .admin-data-stat-icon {
    background: rgba(239, 68, 68, 0.12);
    color: #dc2626;
}

.admin-data-stat-body {
    display: flex;
    flex-direction: column;
    min-width: 0;
    gap: 0.1rem;
}

.admin-data-stat-label {
    color: var(--cn-muted);
    font-size: 0.75rem;
    font-weight: 600;
}

.admin-data-stat-body strong {
    font-size: 1.35rem;
    line-height: 1.2;
    letter-spacing: -0.02em;
}

.admin-data-stat-arrow {
    margin-left: auto;
    color: var(--cn-subtle);
    font-size: 0.72rem;
    opacity: 0;
    transition: opacity 0.15s ease, transform 0.15s ease;
}

.admin-data-stat:hover .admin-data-stat-arrow,
.admin-data-stat.active .admin-data-stat-arrow {
    opacity: 1;
    transform: translateX(2px);
}

.admin-data-filters {
    margin-bottom: 1rem;
    padding: 0.9rem 1rem;
    background: var(--cn-card);
    border: 1px solid var(--cn-border);
    border-radius: 16px;
    box-shadow: var(--cn-shadow);
}

.admin-data-filters-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.6rem;
}

.admin-data-search {
    flex: 1 1 260px;
    min-width: 220px;
}

.admin-data-search :deep(.p-inputtext) {
    width: 100%;
}

.admin-data-filters-row :deep(.p-dropdown) {
    min-width: 10rem;
}

.admin-data-filters-row :deep(.p-calendar) {
    min-width: 15rem;
}

.admin-data-summary {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.75rem;
    margin-top: 0.7rem;
    color: var(--cn-muted);
    font-size: 0.78rem;
}

.admin-data-filter-hint {
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
    color: var(--cn-accent);
    font-weight: 600;
}

@media screen and (max-width: 1100px) {
    .admin-data-overview {
        grid-template-columns: repeat(2, minmax(0, 1fr));
    }
}

@media screen and (max-width: 768px) {
    .admin-data-filters-row {
        align-items: stretch;
    }

    .admin-data-search,
    .admin-data-filters-row :deep(.p-dropdown),
    .admin-data-filters-row :deep(.p-calendar) {
        flex: 1 1 100%;
        width: 100%;
        min-width: 0;
    }

    .admin-data-filters-row :deep(.p-button) {
        flex: 1 1 auto;
    }
}

@media screen and (max-width: 480px) {
    .admin-data-overview {
        gap: 0.6rem;
    }

    .admin-data-stat {
        padding: 0.8rem;
        gap: 0.6rem;
    }

    .admin-data-stat-icon {
        width: 2.1rem;
        height: 2.1rem;
    }

    .admin-data-stat-body strong {
        font-size: 1.15rem;
    }

    .admin-data-stat-arrow {
        display: none;
    }
}
</style>
