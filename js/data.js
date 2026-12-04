/* 供应链与采购看板 · 数据
 *
 * 说明：
 * 1. 采购订单、采购需求、供应商均可在页面内录入/编辑，并保存到浏览器本地（localStorage）；
 * 2. 采购订单还支持通过「数据管理」页导入 CSV 覆盖；
 * 3. 本文件内的数据为首次打开的示例数据，可视为初始主数据种子；
 * 4. 日期均以「今天」为基准生成，便于演示，替换真实数据时直接写固定日期。
 */

const SCP_DATA = (function () {
  const TODAY = new Date();
  TODAY.setHours(0, 0, 0, 0);

  const pad2 = n => String(n).padStart(2, '0');
  const fmtDate = d => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  const dayShift = n => {
    const d = new Date(TODAY);
    d.setDate(d.getDate() + n);
    return fmtDate(d);
  };

  /* 品类配色 */
  const CATEGORY_COLOR = {
    '传动件': '#2f5bea',
    '电机驱动': '#7c5cff',
    '传感器': '#0f9d8f',
    '计算电控': '#e8813a',
    '结构件': '#8a94a6',
    '线束连接': '#2fa84f',
    '电源': '#d4a017',
    '执行器': '#d94f8a',
    '其他': '#6b7280'
  };

  /* 物料主数据
   * stock 当前库存 / safety 安全库存 / transit 在途 / leadTime 采购交期(天)
   * dailyUsage 日均消耗 / singleSource 是否单一来源
   */
  const materials = [
    { sku: 'JT-1001', name: '谐波减速器 CSD-20', category: '传动件', unit: '台', stock: 42, safety: 60, transit: 100, leadTime: 75, dailyUsage: 3.2, price: 3800, supplier: '绿的谐波', singleSource: true, location: 'A1-03' },
    { sku: 'JT-1002', name: '无框力矩电机 TBM-6013', category: '电机驱动', unit: '台', stock: 128, safety: 40, transit: 0, leadTime: 45, dailyUsage: 2.8, price: 4500, supplier: '步科电气', singleSource: false, location: 'A2-01' },
    { sku: 'JT-1003', name: '一体化关节模组 JM-70', category: '传动件', unit: '套', stock: 18, safety: 30, transit: 40, leadTime: 60, dailyUsage: 1.4, price: 12800, supplier: '因时机器人', singleSource: true, location: 'A1-07' },
    { sku: 'SN-2001', name: '六维力传感器 Mini45', category: '传感器', unit: '个', stock: 60, safety: 24, transit: 0, leadTime: 90, dailyUsage: 0.9, price: 8900, supplier: '坤维科技', singleSource: true, location: 'B1-02' },
    { sku: 'SN-2002', name: '深度相机 D435i', category: '传感器', unit: '台', stock: 34, safety: 30, transit: 50, leadTime: 30, dailyUsage: 1.6, price: 2100, supplier: '奥比中光', singleSource: false, location: 'B1-05' },
    { sku: 'SN-2003', name: 'IMU 惯性测量单元 BMI088', category: '传感器', unit: '片', stock: 640, safety: 200, transit: 0, leadTime: 28, dailyUsage: 12, price: 120, supplier: '博世传感', singleSource: false, location: 'B2-09' },
    { sku: 'SN-2004', name: '绝对值编码器 19bit', category: '传感器', unit: '个', stock: 55, safety: 80, transit: 100, leadTime: 56, dailyUsage: 4.5, price: 640, supplier: '多摩川', singleSource: true, location: 'B1-08' },
    { sku: 'CP-3001', name: '计算单元 Jetson Orin NX', category: '计算电控', unit: '台', stock: 9, safety: 20, transit: 30, leadTime: 70, dailyUsage: 0.8, price: 6800, supplier: '联强国际', singleSource: true, location: 'C1-01' },
    { sku: 'CP-3002', name: '运动控制板 MCB-V3', category: '计算电控', unit: '块', stock: 96, safety: 50, transit: 0, leadTime: 35, dailyUsage: 2.2, price: 1500, supplier: '华创电子', singleSource: false, location: 'C1-04' },
    { sku: 'PW-4001', name: '动力电池包 48V 20Ah', category: '电源', unit: '组', stock: 58, safety: 40, transit: 60, leadTime: 40, dailyUsage: 1.1, price: 2600, supplier: '亿纬锂能', singleSource: false, location: 'D1-02' },
    { sku: 'ST-5001', name: '铝合金结构件 CNC-AL6061', category: '结构件', unit: '件', stock: 88, safety: 150, transit: 200, leadTime: 25, dailyUsage: 9.5, price: 380, supplier: '苏州精工', singleSource: false, location: 'E1-11' },
    { sku: 'ST-5002', name: '碳纤维外壳 CF-Shell-A', category: '结构件', unit: '件', stock: 74, safety: 60, transit: 0, leadTime: 45, dailyUsage: 2.0, price: 920, supplier: '恒神股份', singleSource: true, location: 'E2-03' },
    { sku: 'ST-5003', name: '关节外壳压铸件 YZ-12', category: '结构件', unit: '件', stock: 130, safety: 100, transit: 150, leadTime: 50, dailyUsage: 5.0, price: 260, supplier: '广东鸿图', singleSource: false, location: 'E1-06' },
    { sku: 'EL-6001', name: '柔性排线 FPC-24P', category: '线束连接', unit: '条', stock: 1200, safety: 300, transit: 0, leadTime: 20, dailyUsage: 25, price: 18, supplier: '立讯精密', singleSource: false, location: 'F1-02' },
    { sku: 'HD-7001', name: '灵巧手模组 DH-12', category: '执行器', unit: '套', stock: 8, safety: 20, transit: 20, leadTime: 65, dailyUsage: 0.6, price: 15800, supplier: '因时机器人', singleSource: true, location: 'G1-01' },
    { sku: 'OT-8001', name: '急停与开关套件', category: '其他', unit: '套', stock: 260, safety: 100, transit: 0, leadTime: 15, dailyUsage: 3.0, price: 45, supplier: '欧姆龙', singleSource: false, location: 'H1-04' }
  ];

  /* 货源清单：物料 × 供应商，一条 = 一个在册货源
   * prefer 是否首选（决定默认供应商、交期与协议价）/ price 协议价 / leadTime 该货源交期(天) / vendorSku 供应商料号
   * 同一物料只有 1 条货源即单一来源风险；货源可增删、可切换首选
   */
  const sources = [
    { sku: 'JT-1001', supplier: '绿的谐波', prefer: true, price: 3800, leadTime: 75, vendorSku: 'CSD-20-100' },
    { sku: 'JT-1002', supplier: '步科电气', prefer: true, price: 4500, leadTime: 45, vendorSku: 'TBM-6013' },
    { sku: 'JT-1002', supplier: '因时机器人', prefer: false, price: 4800, leadTime: 65, vendorSku: 'TBM-6013-JM' },
    { sku: 'JT-1003', supplier: '因时机器人', prefer: true, price: 12800, leadTime: 60, vendorSku: 'JM-70' },
    { sku: 'SN-2001', supplier: '坤维科技', prefer: true, price: 8900, leadTime: 90, vendorSku: 'MINI45' },
    { sku: 'SN-2002', supplier: '奥比中光', prefer: true, price: 2100, leadTime: 30, vendorSku: 'D435I' },
    { sku: 'SN-2002', supplier: '联强国际', prefer: false, price: 2280, leadTime: 70, vendorSku: 'D435I-INTL' },
    { sku: 'SN-2003', supplier: '博世传感', prefer: true, price: 120, leadTime: 28, vendorSku: 'BMI088' },
    { sku: 'SN-2003', supplier: '多摩川', prefer: false, price: 135, leadTime: 56, vendorSku: 'BMI088-TMC' },
    { sku: 'SN-2004', supplier: '多摩川', prefer: true, price: 640, leadTime: 56, vendorSku: 'TS5700N8501' },
    { sku: 'CP-3001', supplier: '联强国际', prefer: true, price: 6800, leadTime: 70, vendorSku: 'ORIN-NX-16G' },
    { sku: 'CP-3002', supplier: '华创电子', prefer: true, price: 1500, leadTime: 35, vendorSku: 'MCB-V3' },
    { sku: 'CP-3002', supplier: '联强国际', prefer: false, price: 1680, leadTime: 70, vendorSku: 'MCB-V3-INTL' },
    { sku: 'PW-4001', supplier: '亿纬锂能', prefer: true, price: 2600, leadTime: 40, vendorSku: '48V20AH' },
    { sku: 'PW-4001', supplier: '联强国际', prefer: false, price: 2820, leadTime: 70, vendorSku: '48V20AH-INTL' },
    { sku: 'ST-5001', supplier: '苏州精工', prefer: true, price: 380, leadTime: 25, vendorSku: 'CNC-AL6061' },
    { sku: 'ST-5001', supplier: '广东鸿图', prefer: false, price: 410, leadTime: 50, vendorSku: 'AL6061-DG' },
    { sku: 'ST-5002', supplier: '恒神股份', prefer: true, price: 920, leadTime: 45, vendorSku: 'CF-SHELL-A' },
    { sku: 'ST-5003', supplier: '广东鸿图', prefer: true, price: 260, leadTime: 50, vendorSku: 'YZ-12' },
    { sku: 'ST-5003', supplier: '苏州精工', prefer: false, price: 295, leadTime: 25, vendorSku: 'YZ-12-SZ' },
    { sku: 'EL-6001', supplier: '立讯精密', prefer: true, price: 18, leadTime: 20, vendorSku: 'FPC-24P' },
    { sku: 'EL-6001', supplier: '华创电子', prefer: false, price: 21, leadTime: 35, vendorSku: 'FPC-24P-HC' },
    { sku: 'HD-7001', supplier: '因时机器人', prefer: true, price: 15800, leadTime: 65, vendorSku: 'DH-12' },
    { sku: 'OT-8001', supplier: '欧姆龙', prefer: true, price: 45, leadTime: 15, vendorSku: 'E-STOP-KIT' },
    { sku: 'OT-8001', supplier: '联强国际', prefer: false, price: 52, leadTime: 70, vendorSku: 'E-STOP-KIT-INTL' }
  ];

  /* 供应商主数据：onTime 准时交付率(%) / quality 来料合格率(%) / amount 本年采购额(万元) */
  const suppliers = [
    { name: '绿的谐波', category: '传动件', level: 'A', onTime: 96, quality: 99.2, amount: 1286, leadTime: 75, region: '苏州' },
    { name: '步科电气', category: '电机驱动', level: 'A', onTime: 94, quality: 98.6, amount: 742, leadTime: 45, region: '上海' },
    { name: '因时机器人', category: '执行器', level: 'B', onTime: 88, quality: 97.5, amount: 968, leadTime: 65, region: '北京' },
    { name: '坤维科技', category: '传感器', level: 'A', onTime: 92, quality: 99.0, amount: 536, leadTime: 90, region: '常州' },
    { name: '奥比中光', category: '传感器', level: 'B', onTime: 85, quality: 96.8, amount: 412, leadTime: 30, region: '深圳' },
    { name: '博世传感', category: '传感器', level: 'A', onTime: 97, quality: 99.6, amount: 168, leadTime: 28, region: '上海' },
    { name: '多摩川', category: '传感器', level: 'A', onTime: 95, quality: 99.1, amount: 288, leadTime: 56, region: '上海' },
    { name: '联强国际', category: '计算电控', level: 'C', onTime: 72, quality: 99.8, amount: 486, leadTime: 70, region: '新加坡' },
    { name: '华创电子', category: '计算电控', level: 'B', onTime: 90, quality: 97.2, amount: 396, leadTime: 35, region: '深圳' },
    { name: '亿纬锂能', category: '电源', level: 'A', onTime: 93, quality: 98.9, amount: 356, leadTime: 40, region: '惠州' },
    { name: '苏州精工', category: '结构件', level: 'B', onTime: 81, quality: 95.2, amount: 388, leadTime: 25, region: '苏州' },
    { name: '恒神股份', category: '结构件', level: 'C', onTime: 76, quality: 93.4, amount: 164, leadTime: 45, region: '丹阳' },
    { name: '广东鸿图', category: '结构件', level: 'B', onTime: 89, quality: 97.1, amount: 302, leadTime: 50, region: '佛山' },
    { name: '立讯精密', category: '线束连接', level: 'A', onTime: 98, quality: 99.5, amount: 226, leadTime: 20, region: '东莞' },
    { name: '欧姆龙', category: '其他', level: 'B', onTime: 91, quality: 98.2, amount: 96, leadTime: 15, region: '上海' }
  ];

  /* 采购订单
   * qty 数量 / received 已到货数量 / price 含税单价(元)
   * orderDate 下单日期 / eta 预计到货
   */
  const orders = [
    { po: 'PO-2026-1041', sku: 'JT-1001', supplier: '绿的谐波', qty: 120, received: 60, price: 3800, orderDate: dayShift(-46), eta: dayShift(-6), status: '部分到货', project: 'H1 人形机器人', buyer: '陈晓', note: '第二批已补发' },
    { po: 'PO-2026-1042', sku: 'JT-1003', supplier: '因时机器人', qty: 40, received: 0, price: 12800, orderDate: dayShift(-38), eta: dayShift(-2), status: '在途', project: 'H1 人形机器人', buyer: '李萌', note: '口岸清关中' },
    { po: 'PO-2026-1043', sku: 'CP-3001', supplier: '联强国际', qty: 30, received: 0, price: 6800, orderDate: dayShift(-64), eta: dayShift(-9), status: '生产中', project: 'H1 人形机器人', buyer: '王宇', note: '原厂缺货，二次延期' },
    { po: 'PO-2026-1044', sku: 'ST-5001', supplier: '苏州精工', qty: 300, received: 0, price: 380, orderDate: dayShift(-30), eta: dayShift(2), status: '在途', project: 'W2 轮式平台', buyer: '陈晓', note: '' },
    { po: 'PO-2026-1045', sku: 'SN-2001', supplier: '坤维科技', qty: 24, received: 24, price: 8900, orderDate: dayShift(-95), eta: dayShift(-30), status: '已到货', project: 'H1 人形机器人', buyer: '李萌', note: '' },
    { po: 'PO-2026-1046', sku: 'HD-7001', supplier: '因时机器人', qty: 20, received: 8, price: 15800, orderDate: dayShift(-52), eta: dayShift(-12), status: '部分到货', project: 'D1 灵巧手', buyer: '王宇', note: '供应商产能紧张' },
    { po: 'PO-2026-1047', sku: 'SN-2002', supplier: '奥比中光', qty: 50, received: 0, price: 2100, orderDate: dayShift(-16), eta: dayShift(9), status: '已下单', project: 'H1 人形机器人', buyer: '陈晓', note: '' },
    { po: 'PO-2026-1048', sku: 'ST-5003', supplier: '广东鸿图', qty: 200, received: 0, price: 260, orderDate: dayShift(-25), eta: dayShift(6), status: '生产中', project: 'W2 轮式平台', buyer: '李萌', note: '' },
    { po: 'PO-2026-1049', sku: 'PW-4001', supplier: '亿纬锂能', qty: 60, received: 60, price: 2600, orderDate: dayShift(-58), eta: dayShift(-20), status: '已到货', project: 'H1 人形机器人', buyer: '王宇', note: '' },
    { po: 'PO-2026-1050', sku: 'EL-6001', supplier: '立讯精密', qty: 3000, received: 3000, price: 18, orderDate: dayShift(-20), eta: dayShift(-8), status: '已关闭', project: 'W2 轮式平台', buyer: '陈晓', note: '' },
    { po: 'PO-2026-1051', sku: 'SN-2004', supplier: '多摩川', qty: 200, received: 100, price: 640, orderDate: dayShift(-44), eta: dayShift(-1), status: '部分到货', project: 'H1 人形机器人', buyer: '李萌', note: '缺料待补发' },
    { po: 'PO-2026-1052', sku: 'JT-1002', supplier: '步科电气', qty: 150, received: 0, price: 4500, orderDate: dayShift(-12), eta: dayShift(21), status: '已下单', project: 'H1 人形机器人', buyer: '王宇', note: '' },
    { po: 'PO-2026-1053', sku: 'ST-5002', supplier: '恒神股份', qty: 120, received: 0, price: 920, orderDate: dayShift(-33), eta: dayShift(-4), status: '在途', project: 'D1 灵巧手', buyer: '陈晓', note: '物流延误' },
    { po: 'PO-2026-1054', sku: 'CP-3002', supplier: '华创电子', qty: 100, received: 100, price: 1500, orderDate: dayShift(-70), eta: dayShift(-40), status: '已到货', project: 'W2 轮式平台', buyer: '李萌', note: '' },
    { po: 'PO-2026-1055', sku: 'SN-2003', supplier: '博世传感', qty: 1000, received: 1000, price: 120, orderDate: dayShift(-66), eta: dayShift(-35), status: '已关闭', project: 'H1 人形机器人', buyer: '王宇', note: '' },
    { po: 'PO-2026-1056', sku: 'OT-8001', supplier: '欧姆龙', qty: 300, received: 300, price: 45, orderDate: dayShift(-88), eta: dayShift(-60), status: '已关闭', project: 'W2 轮式平台', buyer: '陈晓', note: '' },
    { po: 'PO-2026-1057', sku: 'JT-1001', supplier: '绿的谐波', qty: 80, received: 0, price: 3800, orderDate: dayShift(-4), eta: dayShift(62), status: '审批中', project: 'H1 人形机器人', buyer: '李萌', note: '长交期，需提前锁定产能' },
    { po: 'PO-2026-1058', sku: 'SN-2001', supplier: '坤维科技', qty: 12, received: 0, price: 8900, orderDate: dayShift(-6), eta: dayShift(74), status: '已下单', project: 'D1 灵巧手', buyer: '王宇', note: '' },
    { po: 'PO-2026-1059', sku: 'HD-7001', supplier: '因时机器人', qty: 10, received: 0, price: 15800, orderDate: dayShift(-2), eta: dayShift(55), status: '审批中', project: 'D1 灵巧手', buyer: '陈晓', note: '' },
    { po: 'PO-2026-1060', sku: 'ST-5001', supplier: '苏州精工', qty: 250, received: 0, price: 380, orderDate: dayShift(-8), eta: dayShift(15), status: '已下单', project: 'W2 轮式平台', buyer: '李萌', note: '' },
    { po: 'PO-2026-1061', sku: 'PW-4001', supplier: '亿纬锂能', qty: 40, received: 0, price: 2600, orderDate: dayShift(-5), eta: dayShift(33), status: '已下单', project: 'W2 轮式平台', buyer: '王宇', note: '' },
    { po: 'PO-2026-1062', sku: 'CP-3001', supplier: '联强国际', qty: 20, received: 0, price: 6800, orderDate: dayShift(-14), eta: dayShift(40), status: '已下单', project: 'H1 人形机器人', buyer: '陈晓', note: '' },
    { po: 'PO-2026-1063', sku: 'JT-1003', supplier: '因时机器人', qty: 30, received: 15, price: 12800, orderDate: dayShift(-60), eta: dayShift(-15), status: '部分到货', project: 'W2 轮式平台', buyer: '王宇', note: '' },
    { po: 'PO-2026-1064', sku: 'ST-5002', supplier: '恒神股份', qty: 60, received: 60, price: 920, orderDate: dayShift(-110), eta: dayShift(-70), status: '已到货', project: 'D1 灵巧手', buyer: '李萌', note: '' },
    { po: 'PO-2026-1005', sku: 'ST-5001', supplier: '苏州精工', qty: 400, received: 400, price: 380, orderDate: dayShift(-158), eta: dayShift(-150), status: '已关闭', project: 'W2 轮式平台', buyer: '陈晓', note: '' },
    { po: 'PO-2026-1009', sku: 'JT-1003', supplier: '因时机器人', qty: 20, received: 20, price: 12800, orderDate: dayShift(-135), eta: dayShift(-105), status: '已关闭', project: 'W2 轮式平台', buyer: '王宇', note: '' },
    { po: 'PO-2026-1010', sku: 'CP-3002', supplier: '华创电子', qty: 200, received: 200, price: 1500, orderDate: dayShift(-150), eta: dayShift(-120), status: '已关闭', project: 'H1 人形机器人', buyer: '李萌', note: '' },
    { po: 'PO-2026-1011', sku: 'ST-5003', supplier: '广东鸿图', qty: 300, received: 300, price: 260, orderDate: dayShift(-145), eta: dayShift(-115), status: '已关闭', project: 'W2 轮式平台', buyer: '陈晓', note: '' },
    { po: 'PO-2026-1012', sku: 'JT-1002', supplier: '步科电气', qty: 120, received: 120, price: 4500, orderDate: dayShift(-172), eta: dayShift(-140), status: '已关闭', project: 'H1 人形机器人', buyer: '王宇', note: '' },
    { po: 'PO-2026-1018', sku: 'PW-4001', supplier: '亿纬锂能', qty: 50, received: 50, price: 2600, orderDate: dayShift(-140), eta: dayShift(-120), status: '已关闭', project: 'H1 人形机器人', buyer: '李萌', note: '' },
    { po: 'PO-2026-1065', sku: 'SN-2002', supplier: '奥比中光', qty: 40, received: 0, price: 2100, orderDate: dayShift(-1), eta: dayShift(45), status: '审批中', project: 'H1 人形机器人', buyer: '李萌', note: '' },
    { po: 'PO-2026-1066', sku: 'EL-6001', supplier: '立讯精密', qty: 2000, received: 0, price: 18, orderDate: dayShift(-1), eta: dayShift(18), status: '已下单', project: 'W2 轮式平台', buyer: '陈晓', note: '' },
    { po: 'PO-2026-1067', sku: 'JT-1001', supplier: '绿的谐波', qty: 300, received: 0, price: 3800, orderDate: dayShift(-3), eta: dayShift(75), status: '已下单', project: 'H1 人形机器人', buyer: '李萌', note: 'H1 量产备料' },
    { po: 'PO-2026-1068', sku: 'CP-3001', supplier: '联强国际', qty: 40, received: 0, price: 6800, orderDate: dayShift(-2), eta: dayShift(70), status: '已下单', project: 'H1 人形机器人', buyer: '王宇', note: '' },
    { po: 'PO-2026-1069', sku: 'ST-5001', supplier: '苏州精工', qty: 500, received: 0, price: 380, orderDate: dayShift(-3), eta: dayShift(25), status: '已下单', project: 'W2 轮式平台', buyer: '陈晓', note: '' },
    { po: 'PO-2026-1070', sku: 'SN-2001', supplier: '坤维科技', qty: 20, received: 0, price: 8900, orderDate: dayShift(-3), eta: dayShift(87), status: '审批中', project: 'D1 灵巧手', buyer: '王宇', note: '' }
  ];

  /* 收货批次（到货验收记录）
   * 一个订单可能分多次到货，每批记录本批数量与本批结算单价；
   * 订单金额始终按下单锁价 qty × price 计算，实际到货金额 = Σ(本批数量 × 本批单价)，
   * 差额即采购价差，用来解释「同一物料不同时候补货价格不一样」。
   * result：合格入库 / 让步接收 计入到货与库存；不合格退换只留记录。
   * issued：本批已出库量，批次剩余 = qty − issued；库存金额 = Σ(剩余 × 本批单价)。
   */
  const receipt = (id, po, sku, qty, price, date, receiver, result, note) => ({
    id, po, sku, qty, price, issued: 0, date, receiver, result, note: note || ''
  });
  const receipts = [
    receipt('RCV-2026-001', 'PO-2026-1041', 'JT-1001', 40, 3800, dayShift(-40), '郑凯', '合格入库', '首批到货，按订单锁价结算'),
    receipt('RCV-2026-002', 'PO-2026-1041', 'JT-1001', 20, 3950, dayShift(-8), '郑凯', '合格入库', '第二批补发，供应商调价 +3.9%，按本批结算价入账'),
    receipt('RCV-2026-003', 'PO-2026-1045', 'SN-2001', 24, 8900, dayShift(-30), '郑凯', '合格入库', ''),
    receipt('RCV-2026-004', 'PO-2026-1046', 'HD-7001', 8, 15800, dayShift(-12), '郑凯', '让步接收', '2 套外壳轻微划伤，产线可接受，按原价结算'),
    receipt('RCV-2026-005', 'PO-2026-1049', 'PW-4001', 60, 2600, dayShift(-20), '郑凯', '合格入库', ''),
    receipt('RCV-2026-006', 'PO-2026-1050', 'EL-6001', 3000, 18, dayShift(-8), '郑凯', '合格入库', '整单入库'),
    receipt('RCV-2026-007', 'PO-2026-1051', 'SN-2004', 100, 640, dayShift(-21), '郑凯', '合格入库', '缺料待补发，剩余 100 只等下一批'),
    receipt('RCV-2026-008', 'PO-2026-1063', 'JT-1003', 15, 13100, dayShift(-15), '郑凯', '合格入库', '供应商按最新铜价上调，本批结算价 +2.3%'),
    receipt('RCV-2026-009', 'PO-2026-1064', 'ST-5002', 60, 920, dayShift(-70), '郑凯', '合格入库', ''),
    receipt('RCV-2026-010', 'PO-2026-1005', 'ST-5001', 400, 372, dayShift(-150), '郑凯', '合格入库', '年度框架价 372 元，低于后续市场价'),
    receipt('RCV-2026-011', 'PO-2026-1054', 'CP-3002', 100, 1500, dayShift(-40), '郑凯', '合格入库', ''),
    receipt('RCV-2026-012', 'PO-2026-1010', 'CP-3002', 200, 1460, dayShift(-120), '郑凯', '合格入库', ''),
    receipt('RCV-2026-013', 'PO-2026-1055', 'SN-2003', 1000, 118, dayShift(-35), '郑凯', '合格入库', '1000 片整批享受阶梯价'),
    receipt('RCV-2026-014', 'PO-2026-1009', 'JT-1003', 20, 12800, dayShift(-105), '郑凯', '合格入库', ''),
    receipt('RCV-2026-015', 'PO-2026-1011', 'ST-5003', 300, 260, dayShift(-115), '郑凯', '合格入库', ''),
    receipt('RCV-2026-016', 'PO-2026-1056', 'OT-8001', 300, 45, dayShift(-60), '郑凯', '合格入库', '')
  ];

  /* 验收至少两人：仓库实物验收 + 需求部门技术验收
   * 示例批次按订单所属项目补齐需求部门技术验收人；新验收由弹窗里选择，且必须与仓库验收人不同人。
   */
  const TECH_ACCEPTOR_BY_PROJECT = {
    'H1 人形机器人': ['赵敏', '机器人研发部'],
    'D1 灵巧手': ['周琳', '灵巧手事业部'],
    'W2 轮式平台': ['何川', '整机工程部']
  };
  receipts.forEach(r => {
    const o = orders.filter(x => x.po === r.po)[0] || {};
    const t = TECH_ACCEPTOR_BY_PROJECT[o.project] || ['赵敏', '机器人研发部'];
    r.techReceiver = t[0];
    r.techDept = t[1];
  });

  /* 角色与权限（五个角色）
   * admin     管理员：项目管理、账号与角色、数据库维护、平台设置，并可用全部业务功能
   * scm       供应链：全量订单、采购申请审批、备货计划、供应商与安全库存
   * buyer     采购：本人负责的采购订单录入、采购申请转订单，按计划提前备货
   * warehouse 原料仓库：核验领用需求、按库存出库，缺料转采购申请
   * requester 需求方：提交本人领用需求，跟踪出库与到货进度
   */
  const ROLES = {
    admin: { label: '管理员', desc: '项目与账号维护、数据库导入导出、权限配置，兼有全部业务权限', pages: ['overview', 'orders', 'demands', 'supply', 'suppliers', 'inventory', 'risks', 'data', 'settings'] },
    scm: { label: '供应链', desc: '全量订单、采购申请审批、备货计划、供应商与安全库存维护', pages: ['overview', 'orders', 'demands', 'supply', 'suppliers', 'inventory', 'risks'] },
    buyer: { label: '采购', desc: '本人负责的采购订单、采购申请转订单，按需求计划提前备货', pages: ['overview', 'orders', 'demands', 'supply', 'suppliers', 'risks'] },
    warehouse: { label: '原料仓库', desc: '核验领用需求的实物库存，有货出库、缺料转采购申请', pages: ['demands', 'inventory'] },
    requester: { label: '需求方', desc: '提交本人领用与零星 / 紧急采购需求，查看出库进度与预 计到货时间', pages: ['demands'] }
  };

  /* 操作能力矩阵：all 全部 · own 仅本人 · '' 无
   * 页面可见范围由 ROLES[].pages 控制，这里控制「进去以后能做什么」
   */
  const ROLE_PERMS = {
    admin: {
      orderView: 'all', orderEdit: 'all', receiptEdit: 'all', stockReplenish: 'all', emergencyApprove: 'all',
      demandSubmit: 'all', demandPurchase: 'all', demandInspect: 'all', demandApprove: 'all', demandConvert: 'all', demandDelete: 'all',
      planEdit: 'all', supplierEdit: 'all', materialEdit: 'all',
      dataAdmin: 'all', projectAdmin: 'all', userAdmin: 'all'
    },
    /* 供应链只做审批与主数据维护：不验货、不起草补货需求（补货证据在仓库） */
    scm: {
      orderView: 'all', orderEdit: '', receiptEdit: '', stockReplenish: '', emergencyApprove: '',
      demandSubmit: 'all', demandPurchase: 'all', demandInspect: '', demandApprove: 'all', demandConvert: 'all', demandDelete: '',
      planEdit: 'all', supplierEdit: 'all', materialEdit: 'all',
      dataAdmin: '', projectAdmin: '', userAdmin: ''
    },
    /* 采购不自验其货、不改库存、不发起补货需求，避免监守自盗 */
    buyer: {
      orderView: 'own', orderEdit: 'own', receiptEdit: '', stockReplenish: '', emergencyApprove: '',
      demandSubmit: 'all', demandPurchase: 'all', demandInspect: '', demandApprove: '', demandConvert: 'all', demandDelete: '',
      planEdit: 'all', supplierEdit: '', materialEdit: '',
      dataAdmin: '', projectAdmin: '', userAdmin: ''
    },
    /* 仓库：验收、核验出库、按库存缺口发起补货；不审批、不下单、不改主数据 */
    warehouse: {
      orderView: '', orderEdit: '', receiptEdit: 'all', stockReplenish: 'all', emergencyApprove: '',
      demandSubmit: '', demandPurchase: '', demandInspect: 'all', demandApprove: '', demandConvert: '', demandDelete: '',
      planEdit: '', supplierEdit: '', materialEdit: '',
      dataAdmin: '', projectAdmin: '', userAdmin: ''
    },
    requester: {
      orderView: '', orderEdit: '', receiptEdit: '', stockReplenish: '', emergencyApprove: '',
      demandSubmit: 'own', demandPurchase: '', demandInspect: '', demandApprove: '', demandConvert: '', demandDelete: '',
      planEdit: 'own', supplierEdit: '', materialEdit: '',
      dataAdmin: '', projectAdmin: '', userAdmin: ''
    }
  };

  /* 权限矩阵的行定义：系统设置 → 权限里按模块展示 */
  const PERMISSION_GROUPS = [
    { group: '采购订单', rows: [['orderView', '查看采购订单'], ['orderEdit', '录入 / 编辑采购订单'], ['receiptEdit', '到货验收（仓库执行）']] },
    { group: '需求与领用', rows: [['demandSubmit', '提交领用 / 采购需求'], ['demandPurchase', '代录采购申请'], ['stockReplenish', '发起补货 / 集中采购'], ['demandInspect', '库存核验 / 出库'], ['demandApprove', '审批采购申请（初审）'], ['emergencyApprove', '紧急采购复核（终审）'], ['demandConvert', '转采购订单'], ['demandDelete', '删除需求单']] },
    { group: '计划与主数据', rows: [['planEdit', '需求计划 / 备货'], ['supplierEdit', '供应商主数据'], ['materialEdit', '物料与安全库存']] },
    { group: '平台管理', rows: [['dataAdmin', '数据导入 / 导出 / 重置'], ['projectAdmin', '项目维护'], ['userAdmin', '账号与角色维护']] }
  ];

  const USERS = [
    { id: 'u-zhou', name: '周宁', role: 'admin', title: '供应链负责人 · 平台管理员', dept: '供应链部' },
    { id: 'u-lin', name: '林一', role: 'scm', title: '供应链管理', dept: '供应链部' },
    { id: 'u-chen', name: '陈晓', role: 'buyer', title: '采购执行', dept: '采购部' },
    { id: 'u-li', name: '李萌', role: 'buyer', title: '采购执行', dept: '采购部' },
    { id: 'u-wang', name: '王宇', role: 'buyer', title: '采购执行', dept: '采购部' },
    { id: 'u-zheng', name: '郑凯', role: 'warehouse', title: '仓库管理部 · 原料仓库', dept: '仓库管理部' },
    { id: 'u-zhao', name: '赵敏', role: 'requester', title: '机器人研发部 · 需求方', dept: '机器人研发部' },
    { id: 'u-sun', name: '孙睿', role: 'requester', title: '视觉算法部 · 需求方', dept: '视觉算法部' },
    { id: 'u-he', name: '何川', role: 'requester', title: '整机工程部 · 需求方', dept: '整机工程部' },
    { id: 'u-zhoulin', name: '周琳', role: 'requester', title: '灵巧手事业部 · 需求方', dept: '灵巧手事业部' }
  ];

  /* 项目主数据：由管理员在「系统设置 → 项目」维护，需求 / 订单 / 计划按项目名归集 */
  const projects = [
    { id: 'PJ-001', name: 'H1 人形机器人', owner: '赵敏', dept: '机器人研发部', status: '进行中', note: 'H1 二代样机与小批量试制', createdAt: dayShift(-180) },
    { id: 'PJ-002', name: 'W2 轮式平台', owner: '何川', dept: '整机工程部', status: '进行中', note: '底盘与结构件批量', createdAt: dayShift(-150) },
    { id: 'PJ-003', name: 'D1 灵巧手', owner: '周琳', dept: '灵巧手事业部', status: '进行中', note: '灵巧手二代表配', createdAt: dayShift(-90) }
  ];
  const projectStatuses = ['进行中', '已暂停', '已结项'];

  /* 需求分两类：需求方发起「领用」，仓库核验库存后再决定是否转「采购申请」
   * 领用（LN）：待核验 → 已出库 / 待采购（缺料部分转采购申请）
   *                    待核验 → 已打回（需求方修改后重提，回到待核验） / 已拒绝
   * 采购（PR）：待审批 → 已审批 → 已转订单 → 已关闭
   *                    待审批 → 已打回（修改后重提） / 已拒绝
   */
  const demands = [
    { kind: '采购', purchaseType: '补货采购', id: 'PR-2026-201', sku: 'JT-1001', name: '谐波减速器 CSD-20', qty: 60, project: 'H1 人形机器人', requester: '赵敏', dept: '机器人研发部', needBy: dayShift(20), priority: '高', status: '待审批', note: 'H1 二代样机，月底前需到货', createdAt: dayShift(-3), po: '' },
    { kind: '采购', purchaseType: '零星采购', id: 'PR-2026-202', sku: 'SN-2002', name: '深度相机 D435i', qty: 40, project: 'H1 人形机器人', requester: '孙睿', dept: '视觉算法部', needBy: dayShift(30), priority: '中', status: '已审批', note: '用于数据集采集', createdAt: dayShift(-6), po: '' },
    { kind: '采购', purchaseType: '补货采购', id: 'PR-2026-203', sku: 'HD-7001', name: '灵巧手模组 DH-12', qty: 10, project: 'D1 灵巧手', requester: '周琳', dept: '灵巧手事业部', needBy: dayShift(-5), priority: '高', status: '已转订单', note: '供应商产能紧张，已催第二批', createdAt: dayShift(-52), po: 'PO-2026-1046' },
    { kind: '采购', purchaseType: '集中采购', id: 'PR-2026-204', sku: 'ST-5001', name: '铝合金结构件 CNC-AL6061', qty: 500, project: 'W2 轮式平台', requester: '何川', dept: '整机工程部', needBy: dayShift(15), priority: '中', status: '已转订单', note: '底盘第二批（月度计划集中下单）', createdAt: dayShift(-12), po: 'PO-2026-1069' },
    { kind: '采购', purchaseType: '集中采购', id: 'PR-2026-205', sku: 'CP-3001', name: '计算单元 Jetson Orin NX', qty: 40, project: 'H1 人形机器人', requester: '赵敏', dept: '机器人研发部', needBy: dayShift(60), priority: '高', status: '已转订单', note: '交期长，已提前下单', createdAt: dayShift(-16), po: 'PO-2026-1068' },
    { kind: '采购', purchaseType: '集中采购', id: 'PR-2026-206', sku: 'EL-6001', name: '柔性排线 FPC-24P', qty: 5000, project: 'W2 轮式平台', requester: '何川', dept: '整机工程部', needBy: dayShift(-3), priority: '低', status: '已关闭', note: '已由采购平台直接下单', createdAt: dayShift(-28), po: '' },
    { kind: '采购', purchaseType: '补货采购', id: 'PR-2026-207', sku: 'SN-2004', name: '绝对值编码器 19bit', qty: 300, project: 'H1 人形机器人', requester: '孙睿', dept: '视觉算法部', needBy: dayShift(25), priority: '中', status: '待审批', note: '备用料，雨季前入库', createdAt: dayShift(-1), po: '' },
    /* 已转订单的存量需求：进度由关联采购订单自动推算 */
    { kind: '采购', purchaseType: '补货采购', id: 'PR-2026-188', sku: 'SN-2004', name: '绝对值编码器 19bit', qty: 200, project: 'H1 人形机器人', requester: '孙睿', dept: '视觉算法部', needBy: dayShift(6), priority: '高', status: '已转订单', note: '缺料待补发，已催供应商', createdAt: dayShift(-44), po: 'PO-2026-1051' },
    { kind: '采购', purchaseType: '零星采购', id: 'PR-2026-189', sku: 'SN-2001', name: '六维力传感器 Mini45', qty: 24, project: 'H1 人形机器人', requester: '赵敏', dept: '机器人研发部', needBy: dayShift(-25), priority: '高', status: '已转订单', note: '已全部到货入库', createdAt: dayShift(-95), po: 'PO-2026-1045' },
    /* 审批退单演示：打回可改后重提，拒绝为终态 */
    { kind: '采购', purchaseType: '零星采购', id: 'PR-2026-208', sku: 'ST-5002', name: '碳纤维外壳 CF-Shell-A', qty: 30, project: 'D1 灵巧手', requester: '赵敏', dept: '机器人研发部', needBy: dayShift(18), priority: '高', status: '已打回', note: '外壳需配套新夹具', createdAt: dayShift(-8), po: '', reviewNote: '期望到货早于供应商 45 天交期，请调整到货日期或拆成两批', reviewer: '林一', reviewedAt: dayShift(-1) },
    { kind: '采购', purchaseType: '零星采购', id: 'PR-2026-209', sku: 'JT-1003', name: '一体化关节模组 JM-70', qty: 20, project: 'W2 轮式平台', requester: '何川', dept: '整机工程部', needBy: dayShift(40), priority: '中', status: '已拒绝', note: '春款样机试制', createdAt: dayShift(-10), po: '', reviewNote: '该型号产线已切换，请改用 JM-70B 后重新提交', reviewer: '林一', reviewedAt: dayShift(-4) },
    /* 领用需求：先查库存，库存不够的部分由仓库转采购申请 */
    { kind: '领用', id: 'LN-2026-301', sku: 'JT-1002', name: '无框力矩电机 TBM-6013', qty: 20, project: 'D1 灵巧手', requester: '周琳', dept: '灵巧手事业部', needBy: dayShift(10), priority: '高', status: '待核验', note: '灵巧手二代表配电机', createdAt: dayShift(-2), po: '' },
    { kind: '领用', id: 'LN-2026-302', sku: 'SN-2004', name: '绝对值编码器 19bit', qty: 120, project: 'H1 人形机器人', requester: '孙睿', dept: '视觉算法部', needBy: dayShift(15), priority: '中', status: '待核验', note: '库存不足部分请转采购', createdAt: dayShift(-1), po: '' },
    { kind: '领用', id: 'LN-2026-303', sku: 'SN-2003', name: 'IMU 惯性测量单元 BMI088', qty: 100, project: 'W2 轮式平台', requester: '何川', dept: '整机工程部', needBy: dayShift(6), priority: '中', status: '已出库', note: '', createdAt: dayShift(-5), po: '', issuedQty: 100, issuedAt: dayShift(-3), issuedBy: '郑凯', inspectedAt: dayShift(-3), stockAtCheck: 740, stockAfter: 640, issueBatches: [{ id: 'RCV-2026-013', date: dayShift(-35), qty: 100, price: 118 }], issueCost: 11800, issueAvgPrice: 118, inspectNote: '库存充足，整单出库；成本 ¥11,800（RCV-2026-013 阶梯价 ¥118）' },
    { kind: '领用', id: 'LN-2026-304', sku: 'CP-3001', name: '计算单元 Jetson Orin NX', qty: 40, project: 'H1 人形机器人', requester: '赵敏', dept: '机器人研发部', needBy: dayShift(30), priority: '高', status: '待采购', note: '样机新增 10 台', createdAt: dayShift(-4), po: '', issuedQty: 9, issuedAt: dayShift(-2), issuedBy: '郑凯', inspectedAt: dayShift(-2), stockAtCheck: 18, stockAfter: 9, /* 早期库存无入库批次，按物料参考价结转 */ issueBatches: [{ id: '期初库存', date: '', qty: 9, price: 6800 }], issueCost: 61200, issueAvgPrice: 6800, inspectNote: '库存仅 9 台，已全部出库（期初库存按参考价 ¥6,800 结转），剩余 31 台转采购', purchaseQty: 31, purchaseDemandId: 'PR-2026-210' },
    { kind: '采购', purchaseType: '补货采购', id: 'PR-2026-210', sourceId: 'LN-2026-304', sku: 'CP-3001', name: '计算单元 Jetson Orin NX', qty: 31, project: 'H1 人形机器人', requester: '赵敏', dept: '机器人研发部', needBy: dayShift(30), priority: '高', status: '待审批', note: '由领用需求 LN-2026-304 缺料转采购', createdAt: dayShift(-2), po: '' },
    /* 紧急采购：特事特办，供应链初审通过后还需管理员终审复核 */
    { kind: '采购', purchaseType: '紧急采购', id: 'PR-2026-211', sku: 'HD-7001', name: '灵巧手模组 DH-12', qty: 6, project: 'D1 灵巧手', requester: '周琳', dept: '灵巧手事业部', needBy: dayShift(4), priority: '高', status: '待复核', note: '客户验收节点提前，需 4 天内补 6 套，供应商同意走空运加价', createdAt: dayShift(-1), po: '', reviewNote: '事由属实，同意转管理员复核空运费用', reviewDecision: '初审通过', reviewer: '林一', reviewedAt: dayShift(0), reviewLog: [{ at: dayShift(0), by: '林一', decision: '初审通过', note: '事由属实，同意转管理员复核空运费用' }] }
  ];

  /* 发起人字段：需求人（requester）是用料人，发起人（initiatedBy）是真正提交这张单的岗位。
   * 历史示例单按采购类型回填：补货 / 集中由原料仓库发起，零星由需求人本人发起，
   * 紧急采购 PR-2026-211 由供应链初审发起；新建单据时由 app.js 写入当前登录账号。 */
  demands.forEach(d => {
    if (d.initiatedBy) return;
    const t = d.purchaseType;
    const byWarehouse = t === '补货采购' || t === '集中采购';
    const byScm = t === '紧急采购';
    d.initiatedBy = byScm ? '林一' : byWarehouse ? '郑凯' : (d.requester || '');
    d.initiatedRole = byScm ? 'scm' : byWarehouse ? 'warehouse' : 'requester';
  });

  /* 需求计划（需求方按月提报的滚动预测）
   * month 需求到达月份 YYYY-MM；qty 该月计划用量
   * 与采购需求（PR）的区别：计划只用于提前备货测算，不占库存、不触发下单
   */
  const monthKey = n => {
    const d = new Date(TODAY.getFullYear(), TODAY.getMonth() + n, 1);
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
  };
  const plan = (id, sku, qty, month, project, requester, dept, note) => ({
    id, sku, qty, month, project, requester, dept, note: note || '', updatedAt: dayShift(-2)
  });
  const plans = [
    plan('FC-2026-201', 'JT-1001', 80, monthKey(1), 'H1 人形机器人', '赵敏', '机器人研发部', '二代样机小批量'),
    plan('FC-2026-202', 'JT-1001', 120, monthKey(2), 'H1 人形机器人', '赵敏', '机器人研发部', '小批转中批'),
    plan('FC-2026-203', 'SN-2002', 60, monthKey(1), 'H1 人形机器人', '孙睿', '视觉算法部', ''),
    plan('FC-2026-204', 'SN-2002', 80, monthKey(2), 'H1 人形机器人', '孙睿', '视觉算法部', ''),
    plan('FC-2026-205', 'SN-2004', 400, monthKey(1), 'H1 人形机器人', '孙睿', '视觉算法部', '编码器随关节批量'),
    plan('FC-2026-206', 'CP-3001', 30, monthKey(1), 'H1 人形机器人', '赵敏', '机器人研发部', '交期长，需提前锁产能'),
    plan('FC-2026-207', 'CP-3001', 40, monthKey(2), 'H1 人形机器人', '赵敏', '机器人研发部', ''),
    plan('FC-2026-208', 'ST-5001', 600, monthKey(1), 'W2 轮式平台', '何川', '整机工程部', '底盘第三批'),
    plan('FC-2026-209', 'ST-5001', 800, monthKey(2), 'W2 轮式平台', '何川', '整机工程部', ''),
    plan('FC-2026-210', 'ST-5003', 300, monthKey(1), 'W2 轮式平台', '何川', '整机工程部', ''),
    plan('FC-2026-211', 'HD-7001', 24, monthKey(1), 'D1 灵巧手', '周琳', '灵巧手事业部', ''),
    plan('FC-2026-212', 'HD-7001', 30, monthKey(2), 'D1 灵巧手', '周琳', '灵巧手事业部', '供应商产能紧张'),
    plan('FC-2026-213', 'EL-6001', 6000, monthKey(1), 'W2 轮式平台', '何川', '整机工程部', '小件、用量大，适合合单'),
    plan('FC-2026-214', 'EL-6001', 6000, monthKey(2), 'W2 轮式平台', '何川', '整机工程部', ''),
    plan('FC-2026-215', 'JT-1002', 60, monthKey(1), 'D1 灵巧手', '周琳', '灵巧手事业部', '')
  ];

  return {
    TODAY,
    fmtDate,
    dayShift,
    CATEGORY_COLOR,
    materials,
    sources,
    suppliers,
    orders,
    receipts,
    demands,
    plans,
    ROLES,
    ROLE_PERMS,
    PERMISSION_GROUPS,
    USERS,
    projects,
    projectStatuses,
    categories: ['传动件', '电机驱动', '传感器', '计算电控', '结构件', '线束连接', '电源', '执行器', '其他'],
    statuses: ['审批中', '已下单', '生产中', '在途', '部分到货', '已到货', '已关闭'],
    demandStatuses: ['待核验', '待采购', '待审批', '待复核', '已审批', '已转订单', '已出库', '已打回', '已拒绝', '已关闭'],
    requisitionStatuses: ['待核验', '待采购', '已出库', '已打回', '已拒绝', '已关闭'],
    purchaseStatuses: ['待审批', '待复核', '已审批', '已转订单', '已打回', '已拒绝', '已关闭'],
    /* 采购需求四类：补货 / 集中由仓库发起（集中是汇总多个需求方后合单），零星与紧急可由需求方发起，紧急需两级审核 */
    purchaseTypes: ['补货采购', '零星采购', '集中采购', '紧急采购'],
    priorities: ['高', '中', '低'],
    supplierLevels: ['A', 'B', 'C'],
    supplierStatuses: ['合作中', '暂停合作'],
    receiptResults: ['合格入库', '让步接收', '不合格退换']
  };
})();
