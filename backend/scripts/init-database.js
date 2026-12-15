// Script para inicializar o banco de dados PostgreSQL
const { query } = require('../config/database');

async function initDatabase() {
  try {
    console.log('🔄 Criando tabelas do banco de dados...');

    // Criar tabela de funcionários
    await query(`
      CREATE TABLE IF NOT EXISTS funcionarios (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        nome VARCHAR(100) NOT NULL,
        email VARCHAR(255) UNIQUE NOT NULL,
        telefone VARCHAR(20) NOT NULL,
        cargo VARCHAR(50) NOT NULL,
        departamento VARCHAR(50) NOT NULL,
        data_admissao DATE,
        photo TEXT,
        ativo BOOLEAN DEFAULT true,
        criado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        atualizado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    console.log('✅ Tabela funcionarios criada/verificada');

    // Adicionar coluna photo se não existir
    try {
      await query(`
        ALTER TABLE funcionarios 
        ADD COLUMN IF NOT EXISTS photo TEXT
      `);
      console.log('✅ Coluna photo adicionada/verificada');
    } catch (error) {
      // Coluna pode já existir, ignorar erro
    }

    // Adicionar coluna password se não existir
    try {
      await query(`
        ALTER TABLE funcionarios 
        ADD COLUMN IF NOT EXISTS password TEXT
      `);
      console.log('✅ Coluna password adicionada/verificada');
    } catch (error) {
      // Coluna pode já existir, ignorar erro
    }

    // Remover coluna salario se existir (migração)
    try {
      await query(`
        ALTER TABLE funcionarios 
        DROP COLUMN IF EXISTS salario
      `);
      console.log('✅ Coluna salario removida (se existia)');
    } catch (error) {
      // Ignorar erro se coluna não existir
    }

    await query(`
      CREATE TABLE IF NOT EXISTS company (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        name VARCHAR(150) NOT NULL UNIQUE,
        logo TEXT,
        responsible_name VARCHAR(100),
        email VARCHAR(255),
        phone VARCHAR(20),
        address VARCHAR(255),
        criado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        atualizado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    console.log('✅ Tabela company criada/verificada');

    await query(`ALTER TABLE company ADD COLUMN IF NOT EXISTS logo TEXT`);
    await query(`ALTER TABLE company ADD COLUMN IF NOT EXISTS responsible_name VARCHAR(100)`);
    await query(`ALTER TABLE company ADD COLUMN IF NOT EXISTS email VARCHAR(255)`);
    await query(`ALTER TABLE company ADD COLUMN IF NOT EXISTS phone VARCHAR(20)`);
    await query(`ALTER TABLE company ADD COLUMN IF NOT EXISTS address VARCHAR(255)`);
    console.log('✅ Colunas de logo/contato da company verificadas');

    try {
      await query(`
        ALTER TABLE funcionarios
        ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES company(id)
      `);
      console.log('✅ Coluna company_id adicionada/verificada em funcionarios');
    } catch (error) {
      // Coluna pode já existir
    }

    try {
      await query(`
        ALTER TABLE funcionarios
        ADD COLUMN IF NOT EXISTS sector VARCHAR(50)
      `);
      console.log('✅ Coluna sector adicionada/verificada em funcionarios');
    } catch (error) {
      // Coluna pode já existir
    }

    await query(`
      INSERT INTO company (name)
      VALUES ('Parisi Bathware Sydney'), ('Double-Y Warehouse System'), ('Alpha & Omega Church')
      ON CONFLICT (name) DO NOTHING
    `);
    console.log('✅ Company seeds Parisi Bathware Sydney, Double-Y Warehouse System e Alpha & Omega Church verificadas');

    const { ensureChurchServiceOrderSchema } = require('./ensure-church-service-order');
    await ensureChurchServiceOrderSchema();
    console.log('✅ Tabela church_service_order e colunas de posicionamento verificadas');

    // Criar tabela de itens do warehouse
    await query(`
      CREATE TABLE IF NOT EXISTS warehouse_items (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        codigo VARCHAR(50) UNIQUE NOT NULL,
        barcode NUMERIC(20),
        nome VARCHAR(100) NOT NULL,
        categoria VARCHAR(50) NOT NULL,
        quantidade INTEGER DEFAULT 0,
        quantidade_minima INTEGER DEFAULT 0,
        localizacao VARCHAR(50),
        preco_unitario DECIMAL(10,2) DEFAULT 0,
        fornecedor VARCHAR(100),
        descricao TEXT,
        criado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        atualizado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    console.log('✅ Tabela warehouse_items criada/verificada');

    // Migração: adicionar coluna barcode em warehouse_items (bases existentes)
    await query(`
      ALTER TABLE warehouse_items
      ADD COLUMN IF NOT EXISTS barcode NUMERIC(20)
    `);
    console.log('✅ warehouse_items.barcode adicionada/verificada');

    await query(`
      ALTER TABLE warehouse_items
      ADD COLUMN IF NOT EXISTS subcategoria VARCHAR(50)
    `);
    console.log('✅ warehouse_items.subcategoria adicionada/verificada');

    await query(`
      ALTER TABLE warehouse_items
      ADD COLUMN IF NOT EXISTS photo TEXT
    `);
    console.log('✅ warehouse_items.photo adicionada/verificada');

    await query(`
      ALTER TABLE warehouse_items
      ADD COLUMN IF NOT EXISTS supplier_product_code VARCHAR(100)
    `);
    console.log('✅ warehouse_items.supplier_product_code adicionada/verificada');

    // Criar tabela de movimentações do warehouse
    await query(`
      CREATE TABLE IF NOT EXISTS warehouse_movements (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        item_id UUID NOT NULL REFERENCES warehouse_items(id) ON DELETE CASCADE,
        tipo VARCHAR(10) NOT NULL CHECK (tipo IN ('entrada', 'saida')),
        quantidade INTEGER NOT NULL,
        motivo TEXT,
        data_movimentacao TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    console.log('✅ Tabela warehouse_movements criada/verificada');

    // Criar tabela type_movement (tipos de movimentação)
    await query(`
      CREATE TABLE IF NOT EXISTS type_movement (
        tymo_cd_id SERIAL PRIMARY KEY,
        tymo_nm_movement VARCHAR(50),
        tymo_cd_control VARCHAR(50)
      )
    `);
    await query(`
      ALTER TABLE type_movement ADD COLUMN IF NOT EXISTS tymo_cd_control VARCHAR(50)
    `);
    console.log('✅ Tabela type_movement criada/verificada');

    // Inserir dados iniciais em type_movement (só se a tabela estiver vazia)
    try {
      const countRes = await query(`SELECT COUNT(*) AS n FROM type_movement`);
      const n = countRes.rows && countRes.rows[0] ? parseInt(countRes.rows[0].n, 10) : 0;
      if (n === 0) {
        await query(`
          INSERT INTO type_movement (tymo_nm_movement, tymo_cd_control) VALUES
          ('Customer Order', 'Low'),
          ('Stock Adjustament', 'Down or UP'),
          ('Product Purchase', 'UP'),
          ('Count Check', 'Down ou UP'),
          ('Movement Between Locations', 'Down or UP')
        `);
        console.log('✅ type_movement: dados iniciais inseridos');
      }
    } catch (e) {
      console.warn('⚠️ type_movement: inserção inicial ignorada ou já existente:', e.message);
    }

    // Criar tabela phase_movement (fases do movimento)
    await query(`
      CREATE TABLE IF NOT EXISTS phase_movement (
        phmo_sq_id    SERIAL PRIMARY KEY,
        tymo_sq_id    INTEGER NOT NULL REFERENCES type_movement(tymo_cd_id),
        phmo_ds_phase VARCHAR(50),
        phmo_nr_sequence INTEGER
      )
    `);
    console.log('✅ Tabela phase_movement criada/verificada');

    // Inserir fases 2 e 3 em phase_movement (tymo_cd_id = 1) se não existirem
    try {
      await query(`
        INSERT INTO phase_movement (tymo_sq_id, phmo_ds_phase, phmo_nr_sequence)
        SELECT 1, 'Order Sent for Picking', 10
        WHERE NOT EXISTS (SELECT 1 FROM phase_movement WHERE phmo_ds_phase = 'Order Sent for Picking')
      `);
      await query(`
        INSERT INTO phase_movement (tymo_sq_id, phmo_ds_phase, phmo_nr_sequence)
        SELECT 1, 'Separation and Picking', 15
        WHERE NOT EXISTS (SELECT 1 FROM phase_movement WHERE phmo_ds_phase = 'Separation and Picking')
      `);
      await query(`
        INSERT INTO phase_movement (tymo_sq_id, phmo_ds_phase, phmo_nr_sequence)
        SELECT 1, 'Sent for Double Checking', 20
        WHERE NOT EXISTS (SELECT 1 FROM phase_movement WHERE phmo_ds_phase = 'Sent for Double Checking')
      `);
      console.log('✅ phase_movement: fases 2, 3 e 4 verificadas');
    } catch (e) {
      console.warn('⚠️ phase_movement fases 2/3 (pode ser esperado):', e.message);
    }

    // Criar tabela movement (movimentações)
    await query(`
      CREATE TABLE IF NOT EXISTS movement (
        move_cd_id          SERIAL PRIMARY KEY,
        tymo_cd_id          INTEGER NOT NULL REFERENCES type_movement(tymo_cd_id),
        move_cd_destination INTEGER,
        move_dt_movement    TIMESTAMP,
        move_cd_movement    VARCHAR(50)
      )
    `);
    await query(`
      ALTER TABLE movement
      ADD COLUMN IF NOT EXISTS move_cd_destination INTEGER
    `);
    console.log('✅ Tabela movement criada/verificada');

    // Criar tabela movement_item (itens de cada movimentação)
    await query(`
      CREATE TABLE IF NOT EXISTS movement_item (
        moit_cd_id       SERIAL PRIMARY KEY,
        move_cd_id       INTEGER NOT NULL REFERENCES movement(move_cd_id) ON DELETE CASCADE,
        product_code     VARCHAR(50) NOT NULL REFERENCES warehouse_items(codigo),
        move_qt_movement  INTEGER NOT NULL,
        UNIQUE (move_cd_id, product_code)
      )
    `);
    console.log('✅ Tabela movement_item criada/verificada');

    // Criar tabela phase_movement_item (itens por fase de movimento)
    await query(`
      CREATE TABLE IF NOT EXISTS phase_movement_item (
        phmi_cd_id             SERIAL PRIMARY KEY,
        phmo_sq_id             INTEGER NOT NULL REFERENCES phase_movement(phmo_sq_id),
        moit_cd_id             INTEGER NOT NULL REFERENCES movement_item(moit_cd_id),
        phmi_qt_movement       INTEGER,
        phmi_qt_picked         INTEGER,
        phmi_qt_double_checked INTEGER,
        phmi_cd_motivo         INTEGER
          CHECK (phmi_cd_motivo IN (1, 2)),
        id_funcionario         UUID REFERENCES funcionarios(id)
      )
    `);
    console.log('✅ Tabela phase_movement_item criada/verificada');

    // Migração: adicionar id_funcionario em phase_movement_item se não existir
    try {
      await query(`
        ALTER TABLE phase_movement_item
        ADD COLUMN IF NOT EXISTS id_funcionario UUID REFERENCES funcionarios(id)
      `);
      console.log('✅ phase_movement_item: coluna id_funcionario adicionada/verificada');
    } catch (e) {
      console.warn('⚠️ phase_movement_item id_funcionario (pode ser esperado):', e.message);
    }

    // Migração: se movement_item existir sem moit_cd_id, adicionar coluna e alterar PK
    try {
      const hasCol = await query(`
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'movement_item' AND column_name = 'moit_cd_id'
      `);
      if (!hasCol.rows || hasCol.rows.length === 0) {
        await query(`ALTER TABLE movement_item ADD COLUMN moit_cd_id SERIAL`);
        await query(`ALTER TABLE movement_item DROP CONSTRAINT IF EXISTS movement_item_pkey`);
        await query(`ALTER TABLE movement_item ADD PRIMARY KEY (moit_cd_id)`);
        await query(`ALTER TABLE movement_item ADD CONSTRAINT movement_item_move_product_unique UNIQUE (move_cd_id, product_code)`);
        console.log('✅ movement_item: moit_cd_id adicionado e PK alterada');
      }
    } catch (e) {
      console.warn('⚠️ Migração movement_item moit_cd_id (pode ser esperado):', e.message);
    }

    // Criar tabela customer (clientes)
    await query(`
      CREATE TABLE IF NOT EXISTS customer (
        cust_cd_id       SERIAL PRIMARY KEY,
        cust_nm_customer VARCHAR(100),
        cust_cd_code     VARCHAR(20),
        cust_ds_address  VARCHAR(100),
        cust_ds_region   VARCHAR(20),
        cust_ds_phone    VARCHAR(30),
        cust_ds_category VARCHAR(20)
      )
    `);
    await query(`ALTER TABLE customer ADD COLUMN IF NOT EXISTS cust_ds_region VARCHAR(20)`);
    await query(`ALTER TABLE customer ADD COLUMN IF NOT EXISTS cust_ds_phone VARCHAR(30)`);
    await query(`ALTER TABLE customer ADD COLUMN IF NOT EXISTS cust_ds_category VARCHAR(20)`);
    await query(`ALTER TABLE customer ALTER COLUMN cust_nm_customer TYPE VARCHAR(100)`);
    console.log('✅ Tabela customer criada/verificada');

    await query(`
      CREATE TABLE IF NOT EXISTS packing_with_pallet (
        id UUID PRIMARY KEY,
        picking_number VARCHAR(40) NOT NULL,
        customer_code VARCHAR(40),
        customer_reference VARCHAR(80),
        so_number VARCHAR(40),
        deliver_to_address TEXT,
        pack_type VARCHAR(20) NOT NULL,
        pack_count INTEGER,
        photo_path VARCHAR(255),
        tracking_number VARCHAR(80),
        freight_amount NUMERIC(12,2),
        transport VARCHAR(40),
        notes TEXT,
        created_by VARCHAR(100),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await query(`ALTER TABLE packing_with_pallet ADD COLUMN IF NOT EXISTS freight_amount NUMERIC(12,2)`);
    await query(`ALTER TABLE packing_with_pallet ADD COLUMN IF NOT EXISTS parcel_size VARCHAR(20)`);
    await query(`
      CREATE TABLE IF NOT EXISTS packing_with_pallet_item (
        id BIGSERIAL PRIMARY KEY,
        packing_id UUID NOT NULL REFERENCES packing_with_pallet(id) ON DELETE CASCADE,
        line_no INTEGER NOT NULL,
        label VARCHAR(40),
        length_cm NUMERIC(10,2),
        width_cm NUMERIC(10,2),
        height_cm NUMERIC(10,2),
        weight_kg NUMERIC(10,2),
        notes VARCHAR(200)
      )
    `);
    await query(`
      CREATE INDEX IF NOT EXISTS idx_packing_with_pallet_picking
      ON packing_with_pallet (picking_number)
    `);
    console.log('✅ Tabelas packing_with_pallet criadas/verificadas');

    // movement: adicionar FK para customer (cust_cd_id)
    await query(`
      ALTER TABLE movement
      ADD COLUMN IF NOT EXISTS cust_cd_id INTEGER REFERENCES customer(cust_cd_id)
    `);
    console.log('✅ movement.cust_cd_id (FK customer) verificada');

    // Criar tabela de locations do warehouse
    await query(`
      CREATE TABLE IF NOT EXISTS warehouse_locations (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        location VARCHAR(50) UNIQUE NOT NULL,
        status VARCHAR(20) NOT NULL,
        access_type VARCHAR(50) NOT NULL,
        section VARCHAR(50) NOT NULL DEFAULT 'OTHER',
        usuario_inseriu VARCHAR(50),
        usuario_alterou VARCHAR(50),
        criado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        atualizado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    console.log('✅ Tabela warehouse_locations criada/verificada');

    await query(`
      ALTER TABLE warehouse_locations
      ADD COLUMN IF NOT EXISTS section VARCHAR(50) NOT NULL DEFAULT 'OTHER'
    `);
    console.log('✅ warehouse_locations.section verificada');

    await query(`
      ALTER TABLE warehouse_locations
      ADD COLUMN IF NOT EXISTS usuario_inseriu VARCHAR(50)
    `);
    await query(`
      ALTER TABLE warehouse_locations
      ADD COLUMN IF NOT EXISTS usuario_alterou VARCHAR(50)
    `);
    console.log('✅ warehouse_locations.usuario_inseriu / usuario_alterou verificadas');

    // Criar tabela situation_product
    await query(`
      CREATE TABLE IF NOT EXISTS situation_product (
        sipr_sq_number SERIAL PRIMARY KEY,
        sipr_nm_description VARCHAR(255)
      )
    `);
    console.log('✅ Tabela situation_product criada/verificada');

    // Criar tabela system_applications
    await query(`
      CREATE TABLE IF NOT EXISTS system_applications (
        syap_cd_seq SERIAL PRIMARY KEY,
        syap_nm_application VARCHAR(100) NOT NULL,
        syap_ds_detailed VARCHAR(150),
        CONSTRAINT syap_cd_seq_max CHECK (syap_cd_seq >= 1 AND syap_cd_seq <= 9999)
      )
    `);
    console.log('✅ Tabela system_applications criada/verificada');

    const systemApplicationMenus = [
      { application: 'users.html', menuName: 'Users' },
      { application: 'pesquisa.html', menuName: 'Users_search' },
      { application: 'New-Company.html', menuName: 'Master_Data_Company_New' },
      { application: 'search-company.html', menuName: 'Master_Data_Company_Search' },
      { application: 'customer.html', menuName: 'Customer' },
      { application: 'new-customer.html', menuName: 'Customer_New' },
      { application: 'search-customer.html', menuName: 'Customer_Search' },
      { application: 'warehouse.html', menuName: 'Product' },
      { application: 'special-search-product.html', menuName: 'Product_Special_Search' },
      { application: 'Search-Product-Tablet.html', menuName: 'Product_Search_Tablet' },
      { application: 'Search-Product-AR.html', menuName: 'Augmented_Reality_Search_Product' },
      { application: 'search-special-location-a21x.html', menuName: 'Location_Search_Special_A21X' },
      { application: 'upload-warehouse-map.html', menuName: 'Applications_Upload_Warehouse_Map' },
      { application: 'System-Documentation.html', menuName: 'Applications_System_Documentation' },
      { application: 'System-Documentation-Search.html', menuName: 'Applications_System_Documentation_Search' },
      { application: 'System-settings.html', menuName: 'Applications_System_Settings' },
      { application: 'Setting-Screen-Display.html', menuName: 'Applications_Settings_Screen_Display' },
      { application: 'Message-Welcome-Back.html', menuName: 'Applications_Settings_Message_Welcome_Back' },
      { application: 'warehouse-home.html', menuName: 'Home' },
      { application: 'Setting-Forklift-Driver.html', menuName: 'Applications_Settings_Forklift_Driver' },
      { application: 'Setting-Location.html', menuName: 'Applications_Settings_Location' },
      { application: 'News.html', menuName: 'Applications_News' },
      { application: 'News-Search.html', menuName: 'Applications_News_Search' },
      { application: 'Improvements-and-Corrections-Control.html', menuName: 'Applications_Improvements_Corrections' },
      { application: 'Improvements-and-Corrections-Control-Search.html', menuName: 'Applications_Improvements_Corrections' },
      { application: 'Test-Case.html', menuName: 'Applications_Test_Control' },
      { application: 'Test-Case-Search.html', menuName: 'Applications_Test_Control_Search' },
      { application: 'Message-Email.html', menuName: 'Applications_Message_Email' },
      { application: 'Search-Message-Email.html', menuName: 'Applications_Message_Email_Search' },
      { application: 'Search-Email-Send-Log.html', menuName: 'Applications_Message_Email_Send_Log' },
      { application: 'Message-Request.html', menuName: 'Applications_Message_Request' },
      { application: 'Search-Message-Request.html', menuName: 'Applications_Message_Request_Search' },
      { application: 'location.html', menuName: 'Location' },
      { application: 'location-search.html', menuName: 'Location_Search' },
      { application: 'location-smart.html', menuName: 'Location_Smart' },
      { application: 'location-product.html', menuName: 'Location_Product' },
      { application: 'log-location-product.html', menuName: 'Log_location' },
      { application: 'changes-products-between-locations.html', menuName: 'Location_Movement_Changes_Products' },
      { application: 'change-between-location-products.html', menuName: 'Location_Movement_Change_Between_Location_Products' },
      { application: 'movement.html', menuName: 'Movement' },
      { application: 'movement-situation.html', menuName: 'Movement_Situation' },
      { application: 'picking.html', menuName: 'Picking' },
      { application: 'separation-picking.html', menuName: 'Separation_Picking' },
      { application: 'double-checking.html', menuName: 'Double_Checking' },
      { application: 'packing-and-send.html', menuName: 'Packing_and_Send' },
      { application: 'search-packing-and-send.html', menuName: 'Packing_and_Send_Search' },
      { application: 'last-check-label.html', menuName: 'Packing' },
      { application: 'help.html', menuName: 'Help' },
      { application: 'Order_of_Service.html', menuName: 'Church_Order_of_Service' },
      { application: 'Order_of_Service_Search.html', menuName: 'Church_Order_of_Service_Search' },
      { application: 'applications.html', menuName: 'Applications' },
      { application: 'application_users.html', menuName: 'Applications_Users' },
      { application: 'logged-in-users.html', menuName: 'Applications_Logged_In_Users' },
      { application: 'change-password.html', menuName: 'Users_Change_Password' }
    ];

    for (const item of systemApplicationMenus) {
      await query(
        `INSERT INTO system_applications (syap_nm_application, syap_ds_detailed)
         SELECT $1::VARCHAR(100), $2::VARCHAR(150)
         WHERE NOT EXISTS (
           SELECT 1 FROM system_applications WHERE syap_nm_application = $1::VARCHAR(100)
         )`,
        [item.application, item.menuName]
      );
      await query(
        `UPDATE system_applications
         SET syap_ds_detailed = $2::VARCHAR(150)
         WHERE syap_nm_application = $1::VARCHAR(100)`,
        [item.application, item.menuName]
      );
    }
    console.log(`✅ system_applications: ${systemApplicationMenus.length} menu HTML pages verified`);

    const systemApplicationDescriptionFixes = [
      { application: 'Double-Y-Schedule.html', menuName: 'Double_Y_Schedule' },
      { application: 'search-users.html', menuName: 'Users_Search_Legacy' },
      { application: 'new-customer.html', menuName: 'Customer_New' },
      {
        application: 'Improvements-and-Corrections-Control-Search.html',
        menuName: 'Applications_Improvements_Corrections_Search'
      }
    ];

    for (const item of systemApplicationDescriptionFixes) {
      await query(
        `UPDATE system_applications
         SET syap_ds_detailed = $2::VARCHAR(150)
         WHERE syap_nm_application = $1::VARCHAR(100)`,
        [item.application, item.menuName]
      );
    }
    console.log(`✅ system_applications: ${systemApplicationDescriptionFixes.length} duplicate descriptions corrected`);

    await query(`
      UPDATE system_applications
      SET syap_nm_application = 'users.html'
      WHERE syap_nm_application = 'users.html'
    `);

    await query(`
      CREATE UNIQUE INDEX IF NOT EXISTS idx_system_applications_name
      ON system_applications (syap_nm_application)
    `);

    await query(`
      CREATE TABLE IF NOT EXISTS user_applications (
        id_funcionario UUID NOT NULL REFERENCES funcionarios(id) ON DELETE CASCADE,
        syap_cd_seq INTEGER NOT NULL REFERENCES system_applications(syap_cd_seq) ON DELETE CASCADE,
        access_mode VARCHAR(20) NOT NULL DEFAULT 'all',
        criado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (id_funcionario, syap_cd_seq)
      )
    `);
    console.log('✅ Tabela user_applications criada/verificada');

    await query(`
      ALTER TABLE user_applications
      ADD COLUMN IF NOT EXISTS access_mode VARCHAR(20) NOT NULL DEFAULT 'all'
    `);
    await query(`
      UPDATE user_applications
      SET access_mode = 'all'
      WHERE access_mode IS NULL OR TRIM(access_mode) = ''
    `);
    console.log('✅ user_applications.access_mode adicionada/verificada');

    await query(`
      CREATE TABLE IF NOT EXISTS user_sessions (
        id UUID PRIMARY KEY,
        user_key VARCHAR(100) NOT NULL,
        user_name VARCHAR(150),
        user_email VARCHAR(150),
        ip_address VARCHAR(45),
        user_agent TEXT,
        login_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        logout_at TIMESTAMPTZ,
        current_app VARCHAR(100),
        is_active BOOLEAN NOT NULL DEFAULT TRUE
      )
    `);
    await query(`
      CREATE INDEX IF NOT EXISTS idx_user_sessions_active
      ON user_sessions (is_active, last_seen_at DESC)
    `);
    await query(`
      CREATE INDEX IF NOT EXISTS idx_user_sessions_user_key
      ON user_sessions (user_key, is_active)
    `);
    console.log('✅ Tabela user_sessions criada/verificada');

    await query(`
      CREATE TABLE IF NOT EXISTS user_app_visits (
        id BIGSERIAL PRIMARY KEY,
        user_key VARCHAR(100) NOT NULL,
        app VARCHAR(100) NOT NULL,
        visited_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await query(`
      CREATE INDEX IF NOT EXISTS idx_user_app_visits_user_visited
      ON user_app_visits (user_key, visited_at DESC)
    `);
    console.log('✅ Tabela user_app_visits criada/verificada');

    await query(`
      CREATE TABLE IF NOT EXISTS system_documentation (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        title VARCHAR(200) NOT NULL,
        description TEXT,
        file_name VARCHAR(255) NOT NULL,
        stored_name VARCHAR(255) NOT NULL,
        mime_type VARCHAR(100),
        file_size BIGINT,
        uploaded_by UUID REFERENCES funcionarios(id) ON DELETE SET NULL,
        uploaded_by_name VARCHAR(100),
        criado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await query(`CREATE INDEX IF NOT EXISTS idx_system_documentation_title ON system_documentation(title)`);
    await query(`CREATE INDEX IF NOT EXISTS idx_system_documentation_criado ON system_documentation(criado_em DESC)`);
    await query(`ALTER TABLE system_documentation ADD COLUMN IF NOT EXISTS file_data BYTEA`);
    await query(`ALTER TABLE system_documentation ADD COLUMN IF NOT EXISTS sector VARCHAR(50)`);
    console.log('✅ Tabela system_documentation criada/verificada');

    await query(`
      CREATE TABLE IF NOT EXISTS news (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        description TEXT NOT NULL,
        start_date DATE NOT NULL,
        end_date DATE NOT NULL,
        all_sectors BOOLEAN NOT NULL DEFAULT false,
        sectors JSONB NOT NULL DEFAULT '[]'::jsonb,
        created_by UUID REFERENCES funcionarios(id) ON DELETE SET NULL,
        created_by_name VARCHAR(100),
        criado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        atualizado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await query(`
      CREATE TABLE IF NOT EXISTS news_documentation (
        news_id UUID NOT NULL REFERENCES news(id) ON DELETE CASCADE,
        system_documentation_id UUID NOT NULL REFERENCES system_documentation(id) ON DELETE CASCADE,
        PRIMARY KEY (news_id, system_documentation_id)
      )
    `);
    await query(`CREATE INDEX IF NOT EXISTS idx_news_dates ON news(start_date, end_date)`);
    await query(`CREATE INDEX IF NOT EXISTS idx_news_criado ON news(criado_em DESC)`);
    await query(`
      CREATE TABLE IF NOT EXISTS news_read (
        news_id UUID NOT NULL REFERENCES news(id) ON DELETE CASCADE,
        user_key VARCHAR(100) NOT NULL,
        read_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (news_id, user_key)
      )
    `);
    await query(`CREATE INDEX IF NOT EXISTS idx_news_read_user ON news_read(user_key)`);
    console.log('✅ Tabelas news e news_documentation criadas/verificadas');

    await query(`CREATE SEQUENCE IF NOT EXISTS improvements_corrections_request_number_seq`);

    await query(`
      CREATE TABLE IF NOT EXISTS improvements_corrections (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        request_number BIGINT UNIQUE NOT NULL DEFAULT nextval('improvements_corrections_request_number_seq'),
        description TEXT NOT NULL,
        request_type VARCHAR(30) NOT NULL,
        application_name VARCHAR(100),
        application_menu VARCHAR(150),
        situation VARCHAR(30) NOT NULL DEFAULT 'NOT_STARTED',
        request_date DATE,
        finish_date DATE,
        status VARCHAR(20) NOT NULL DEFAULT 'OPEN',
        created_by UUID REFERENCES funcionarios(id) ON DELETE SET NULL,
        created_by_name VARCHAR(100),
        criado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        atualizado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        request_history TEXT,
        CONSTRAINT improvements_corrections_type_chk
          CHECK (request_type IN ('IMPROVEMENT', 'CORRECTION', 'NEW_FUNCTIONALITY')),
        CONSTRAINT improvements_corrections_situation_chk
          CHECK (situation IN ('NOT_STARTED', 'IN_DEVELOPMENT', 'IN_TESTING', 'IN_CLIENT_VALIDATION', 'APPROVED', 'NOT_APPROVED', 'LIVE', 'CANCELLED'))
      )
    `);
    await query(`CREATE INDEX IF NOT EXISTS idx_improvements_corrections_criado ON improvements_corrections(criado_em DESC)`);
    await query(`CREATE INDEX IF NOT EXISTS idx_improvements_corrections_type ON improvements_corrections(request_type)`);
    await query(`ALTER TABLE improvements_corrections ADD COLUMN IF NOT EXISTS request_history TEXT`).catch(() => {});
    console.log('✅ Tabela improvements_corrections criada/verificada');

    await query(`
      CREATE TABLE IF NOT EXISTS email_send_logs (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        message_code VARCHAR(50),
        from_email VARCHAR(255) NOT NULL,
        to_email VARCHAR(255),
        to_name VARCHAR(100),
        subject VARCHAR(255) NOT NULL,
        body_preview TEXT,
        send_status VARCHAR(20) NOT NULL DEFAULT 'FAILED',
        error_message TEXT,
        reference_type VARCHAR(50),
        reference_id UUID,
        reference_number BIGINT,
        sent_by UUID REFERENCES funcionarios(id) ON DELETE SET NULL,
        sent_by_name VARCHAR(100),
        criado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT email_send_logs_status_chk
          CHECK (send_status IN ('SENT', 'FAILED', 'SKIPPED'))
      )
    `);
    await query(`CREATE INDEX IF NOT EXISTS idx_email_send_logs_criado ON email_send_logs(criado_em DESC)`);
    await query(`CREATE INDEX IF NOT EXISTS idx_email_send_logs_status ON email_send_logs(send_status)`);
    console.log('✅ Tabela email_send_logs criada/verificada');

    await query(`CREATE SEQUENCE IF NOT EXISTS message_requests_request_number_seq`);
    await query(`
      CREATE TABLE IF NOT EXISTS message_requests (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        request_number BIGINT UNIQUE NOT NULL DEFAULT nextval('message_requests_request_number_seq'),
        message_type VARCHAR(20) NOT NULL DEFAULT 'EMAIL',
        recipient_name VARCHAR(150),
        recipient_email VARCHAR(255),
        recipient_phone VARCHAR(40),
        subject VARCHAR(255) NOT NULL,
        message_content TEXT NOT NULL,
        priority VARCHAR(20) NOT NULL DEFAULT 'NORMAL',
        desired_date DATE,
        attachment_note VARCHAR(255),
        status VARCHAR(30) NOT NULL DEFAULT 'PENDING',
        assigned_to UUID REFERENCES funcionarios(id) ON DELETE SET NULL,
        assigned_to_name VARCHAR(100),
        rejection_reason TEXT,
        final_subject VARCHAR(255),
        final_content TEXT,
        request_history TEXT,
        created_by UUID REFERENCES funcionarios(id) ON DELETE SET NULL,
        created_by_name VARCHAR(100),
        criado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        atualizado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT message_requests_type_chk
          CHECK (message_type IN ('EMAIL', 'INTERNAL', 'SMS', 'WHATSAPP')),
        CONSTRAINT message_requests_priority_chk
          CHECK (priority IN ('LOW', 'NORMAL', 'HIGH', 'URGENT')),
        CONSTRAINT message_requests_status_chk
          CHECK (status IN ('PENDING', 'UNDER_REVIEW', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'ON_HOLD', 'WAITING_FOR_DRIVER', 'FORKLIFT_DRIVER_SELECTED'))
      )
    `);
    await query(`ALTER TABLE message_requests ADD COLUMN IF NOT EXISTS recipient_phone VARCHAR(40)`).catch(() => {});
    await query(`ALTER TABLE message_requests DROP CONSTRAINT IF EXISTS message_requests_type_chk`).catch(() => {});
    await query(`
      ALTER TABLE message_requests
      ADD CONSTRAINT message_requests_type_chk
        CHECK (message_type IN ('EMAIL', 'INTERNAL', 'SMS', 'WHATSAPP'))
    `).catch(() => {});
    await query(`ALTER TABLE message_requests DROP CONSTRAINT IF EXISTS message_requests_status_chk`).catch(() => {});
    await query(`
      ALTER TABLE message_requests
      ADD CONSTRAINT message_requests_status_chk
        CHECK (status IN ('PENDING', 'UNDER_REVIEW', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'ON_HOLD', 'WAITING_FOR_DRIVER', 'FORKLIFT_DRIVER_SELECTED'))
    `).catch(() => {});
    await query(`CREATE INDEX IF NOT EXISTS idx_message_requests_criado ON message_requests(criado_em DESC)`);
    await query(`CREATE INDEX IF NOT EXISTS idx_message_requests_status ON message_requests(status)`);
    await query(`CREATE INDEX IF NOT EXISTS idx_message_requests_number ON message_requests(request_number)`);
    console.log('✅ Tabela message_requests criada/verificada');

    await query(`
      CREATE TABLE IF NOT EXISTS forklift_drivers (
        funcionario_id UUID PRIMARY KEY REFERENCES funcionarios(id) ON DELETE CASCADE,
        assigned_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
        assigned_by UUID,
        assigned_by_name VARCHAR(100)
      )
    `);
    await query(`
      CREATE INDEX IF NOT EXISTS idx_forklift_drivers_assigned_at
      ON forklift_drivers (assigned_at DESC)
    `);
    console.log('✅ Tabela forklift_drivers criada/verificada');

    await query(`
      CREATE TABLE IF NOT EXISTS forklift_driver_settings (
        id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
        preferred_message_type VARCHAR(10) NOT NULL DEFAULT 'SMS',
        allow_reassign_to_other_driver BOOLEAN NOT NULL DEFAULT false,
        waiting_timeout_enabled BOOLEAN NOT NULL DEFAULT false,
        waiting_timeout_minutes INTEGER NOT NULL DEFAULT 15,
        waiting_timeout_notify_user_ids TEXT NOT NULL DEFAULT '[]',
        updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT forklift_driver_settings_type_chk
          CHECK (preferred_message_type IN ('SMS', 'EMAIL'))
      )
    `);
    await query(`
      ALTER TABLE forklift_driver_settings
      ADD COLUMN IF NOT EXISTS allow_reassign_to_other_driver BOOLEAN NOT NULL DEFAULT false
    `).catch(() => {});
    await query(`
      ALTER TABLE forklift_driver_settings
      ADD COLUMN IF NOT EXISTS waiting_timeout_enabled BOOLEAN NOT NULL DEFAULT false
    `).catch(() => {});
    await query(`
      ALTER TABLE forklift_driver_settings
      ADD COLUMN IF NOT EXISTS waiting_timeout_minutes INTEGER NOT NULL DEFAULT 15
    `).catch(() => {});
    await query(`
      ALTER TABLE forklift_driver_settings
      ADD COLUMN IF NOT EXISTS waiting_timeout_notify_user_ids TEXT NOT NULL DEFAULT '[]'
    `).catch(() => {});
    await query(`
      INSERT INTO forklift_driver_settings (
        id, preferred_message_type, allow_reassign_to_other_driver,
        waiting_timeout_enabled, waiting_timeout_minutes, waiting_timeout_notify_user_ids
      )
      VALUES (1, 'SMS', false, false, 15, '[]')
      ON CONFLICT (id) DO NOTHING
    `);
    console.log('✅ Tabela forklift_driver_settings criada/verificada');

    await query(`CREATE SEQUENCE IF NOT EXISTS test_case_number_seq`);
    await query(`
      CREATE TABLE IF NOT EXISTS test_cases (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        test_case_number INTEGER UNIQUE NOT NULL DEFAULT nextval('test_case_number_seq'),
        test_case_id VARCHAR(20) UNIQUE NOT NULL,
        module VARCHAR(50) NOT NULL,
        test_scenario TEXT NOT NULL,
        pre_condition TEXT,
        test_steps TEXT,
        expected_result TEXT,
        status VARCHAR(30) NOT NULL DEFAULT 'Not Executed',
        severity VARCHAR(20) NOT NULL DEFAULT 'Medium',
        tester VARCHAR(100),
        execution_date DATE,
        comments TEXT,
        evidence_file_name VARCHAR(200),
        evidence_mime_type VARCHAR(100),
        evidence_file_size INTEGER,
        evidence_file_data BYTEA,
        created_by UUID REFERENCES funcionarios(id) ON DELETE SET NULL,
        created_by_name VARCHAR(100),
        criado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        atualizado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT test_cases_module_chk CHECK (module IN (
          'Sales Order', 'Mobile Warehouse', 'Picking', 'Validation Code', 'Integration', 'PDA - Test'
        )),
        CONSTRAINT test_cases_status_chk CHECK (status IN (
          'Not Executed', 'Pass', 'Fail', 'Blocked', 'In Progress'
        )),
        CONSTRAINT test_cases_severity_chk CHECK (severity IN (
          'Critical', 'High', 'Medium', 'Low'
        ))
      )
    `);
    await query(`CREATE INDEX IF NOT EXISTS idx_test_cases_module ON test_cases(module)`);
    await query(`CREATE INDEX IF NOT EXISTS idx_test_cases_status ON test_cases(status)`);
    await query(`CREATE INDEX IF NOT EXISTS idx_test_cases_id ON test_cases(test_case_id)`);
    console.log('✅ Tabela test_cases criada/verificada');

    await query(`
      CREATE TABLE IF NOT EXISTS system_settings (
        setting_key VARCHAR(100) PRIMARY KEY,
        setting_value TEXT NOT NULL,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    const defaultSystemSettings = [
      ['show_header_stats', 'true'],
      ['background_color', '#667eea'],
      ['background_color_end', '#764ba2'],
      ['session_inactivity_minutes', '30']
    ];
    for (const [key, value] of defaultSystemSettings) {
      await query(
        `INSERT INTO system_settings (setting_key, setting_value)
         VALUES ($1, $2)
         ON CONFLICT (setting_key) DO NOTHING`,
        [key, value]
      );
    }
    console.log('✅ Tabela system_settings criada/verificada');

    // Criar tabela location_product (chave primária: location_code, product_code, sipr_sq_number)
    await query(`
      CREATE TABLE IF NOT EXISTS location_product (
        location_code VARCHAR(50) NOT NULL REFERENCES warehouse_locations(location) ON DELETE CASCADE ON UPDATE CASCADE,
        product_code VARCHAR(50) NOT NULL REFERENCES warehouse_items(codigo) ON DELETE CASCADE,
        entry_datetime TIMESTAMP NOT NULL,
        sipr_sq_number INTEGER NOT NULL REFERENCES situation_product(sipr_sq_number) ON DELETE RESTRICT,
        quantity_informed INTEGER DEFAULT 0,
        quantity_current INTEGER DEFAULT 0,
        stat_cd_id VARCHAR(1),
        PRIMARY KEY (location_code, product_code, sipr_sq_number)
      )
    `);
    console.log('✅ Tabela location_product criada/verificada');

    // Permitir renomear location mesmo com location_product vinculados
    try {
      await query(`
        ALTER TABLE location_product
        DROP CONSTRAINT IF EXISTS location_product_location_code_fkey
      `);
      await query(`
        ALTER TABLE location_product
        ADD CONSTRAINT location_product_location_code_fkey
        FOREIGN KEY (location_code)
        REFERENCES warehouse_locations(location)
        ON DELETE CASCADE
        ON UPDATE CASCADE
      `);
      console.log('✅ location_product FK com ON UPDATE CASCADE verificada');
    } catch (err) {
      console.warn('⚠️ location_product FK ON UPDATE CASCADE:', err.message);
    }

    await query(`
      ALTER TABLE location_product
      ADD COLUMN IF NOT EXISTS usuario_inseriu VARCHAR(50)
    `);
    console.log('✅ location_product.usuario_inseriu verificada');

    await query(`
      ALTER TABLE location_product
      ADD COLUMN IF NOT EXISTS situation_details VARCHAR(500)
    `);
    console.log('✅ location_product.situation_details verificada');

    await query(`
      INSERT INTO situation_product (sipr_nm_description)
      SELECT 'Damaged'
      WHERE NOT EXISTS (
        SELECT 1 FROM situation_product
        WHERE LOWER(TRIM(sipr_nm_description)) = 'damaged'
      )
    `);
    console.log('✅ situation_product Damaged verificada');

    // Migração: alterar PK de (location_code, product_code, entry_datetime, sipr_sq_number) para (location_code, product_code, sipr_sq_number)
    try {
      const cols = await query(`
        SELECT a.column_name FROM information_schema.key_column_usage a
        JOIN information_schema.table_constraints t ON t.constraint_name = a.constraint_name AND t.table_schema = a.table_schema
        WHERE t.table_name = 'location_product' AND t.constraint_type = 'PRIMARY KEY'
        ORDER BY a.ordinal_position
      `);
      const pkColumns = (cols.rows || []).map(r => r.column_name || r.attribute_name);
      if (pkColumns.length === 4 && pkColumns.includes('entry_datetime')) {
        await query(`
          DELETE FROM location_product a USING location_product b
          WHERE a.location_code = b.location_code AND a.product_code = b.product_code AND a.sipr_sq_number = b.sipr_sq_number
          AND a.entry_datetime < b.entry_datetime
        `);
        await query(`ALTER TABLE location_product DROP CONSTRAINT location_product_pkey`);
        await query(`ALTER TABLE location_product ADD PRIMARY KEY (location_code, product_code, sipr_sq_number)`);
        console.log('✅ location_product: PK alterada para (location_code, product_code, sipr_sq_number)');
      }
    } catch (err) {
      console.warn('⚠️ Migração PK location_product (pode ser esperado se já estiver atualizada):', err.message);
    }

    // Renomear sta_cd_id para stat_cd_id se existir; senão adicionar stat_cd_id
    try {
      const statCol = await query(`
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'location_product' AND column_name = 'stat_cd_id'
      `);
      const staCol = await query(`
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'location_product' AND column_name = 'sta_cd_id'
      `);

      if ((staCol.rows || []).length > 0 && (statCol.rows || []).length === 0) {
        await query(`ALTER TABLE location_product RENAME COLUMN sta_cd_id TO stat_cd_id`);
        console.log('✅ Coluna sta_cd_id renomeada para stat_cd_id em location_product');
      } else if ((statCol.rows || []).length === 0) {
        await query(`ALTER TABLE location_product ADD COLUMN IF NOT EXISTS stat_cd_id VARCHAR(1)`);
        console.log('✅ Coluna stat_cd_id adicionada/verificada em location_product');
      }
    } catch (err) {
      console.warn('⚠️ Migração stat_cd_id location_product:', err.message);
    }

    // Atualizar todos os registros de location_product para stat_cd_id = 'A'
    await query(`
      UPDATE location_product SET stat_cd_id = 'A'
    `);
    console.log('✅ location_product: stat_cd_id atualizado para "A"');

    // Tabela location_product_log (histórico de alterações)
    await query(`
      CREATE TABLE IF NOT EXISTS location_product_log (
        location_code_log VARCHAR(50) NOT NULL,
        product_code_log VARCHAR(50) NOT NULL,
        entry_datetime_log TIMESTAMP NOT NULL,
        quantity_current_prev_log INTEGER,
        quantity_current_log INTEGER,
        sipr_sq_number INTEGER NOT NULL,
        usuario_alterou_log VARCHAR(50),
        operation_log VARCHAR(10),
        PRIMARY KEY (location_code_log, product_code_log, sipr_sq_number, entry_datetime_log)
      )
    `);
    console.log('✅ Tabela location_product_log criada/verificada');

    await query(`
      ALTER TABLE location_product_log
      ADD COLUMN IF NOT EXISTS usuario_alterou_log VARCHAR(50)
    `);
    await query(`
      ALTER TABLE location_product_log
      ADD COLUMN IF NOT EXISTS operation_log VARCHAR(10)
    `);
    console.log('✅ location_product_log.usuario_alterou_log / operation_log verificadas');

    await query(`DROP TRIGGER IF EXISTS location_product_before_update_log ON location_product`);
    console.log('✅ Trigger legado location_product -> location_product_log removido (log via aplicacao)');

    // Criar índices para melhor performance
    await query(`
      CREATE INDEX IF NOT EXISTS idx_warehouse_items_codigo ON warehouse_items(codigo)
    `);
    await query(`
      CREATE INDEX IF NOT EXISTS idx_warehouse_items_categoria ON warehouse_items(categoria)
    `);
    await query(`
      CREATE INDEX IF NOT EXISTS idx_warehouse_items_barcode ON warehouse_items(barcode)
    `);
    await query(`
      CREATE INDEX IF NOT EXISTS idx_warehouse_items_subcategoria ON warehouse_items(subcategoria)
    `);
    await query(`
      CREATE INDEX IF NOT EXISTS idx_warehouse_movements_item_id ON warehouse_movements(item_id)
    `);
    await query(`
      CREATE INDEX IF NOT EXISTS idx_warehouse_movements_data ON warehouse_movements(data_movimentacao)
    `);
    await query(`
      CREATE INDEX IF NOT EXISTS idx_warehouse_locations_location ON warehouse_locations(location)
    `);
    await query(`
      CREATE INDEX IF NOT EXISTS idx_warehouse_locations_status ON warehouse_locations(status)
    `);
    await query(`
      CREATE INDEX IF NOT EXISTS idx_location_product_location ON location_product(location_code)
    `);
    await query(`
      CREATE INDEX IF NOT EXISTS idx_location_product_product ON location_product(product_code)
    `);
    await query(`
      CREATE INDEX IF NOT EXISTS idx_location_product_entry ON location_product(entry_datetime)
    `);
    await query(`
      CREATE INDEX IF NOT EXISTS idx_location_product_log_location ON location_product_log(location_code_log)
    `);
    await query(`
      CREATE INDEX IF NOT EXISTS idx_location_product_log_product ON location_product_log(product_code_log)
    `);
    await query(`
      CREATE INDEX IF NOT EXISTS idx_location_product_log_entry ON location_product_log(entry_datetime_log)
    `);
    console.log('✅ Índices criados/verificados');

    // Criar função para atualizar updated_at automaticamente
    await query(`
      CREATE OR REPLACE FUNCTION update_updated_at_column()
      RETURNS TRIGGER AS $$
      BEGIN
        NEW.atualizado_em = CURRENT_TIMESTAMP;
        RETURN NEW;
      END;
      $$ language 'plpgsql';
    `);

    // Criar triggers para atualizar updated_at
    await query(`
      DROP TRIGGER IF EXISTS update_funcionarios_updated_at ON funcionarios;
      CREATE TRIGGER update_funcionarios_updated_at
        BEFORE UPDATE ON funcionarios
        FOR EACH ROW
        EXECUTE FUNCTION update_updated_at_column();
    `);

    await query(`
      DROP TRIGGER IF EXISTS update_warehouse_items_updated_at ON warehouse_items;
      CREATE TRIGGER update_warehouse_items_updated_at
        BEFORE UPDATE ON warehouse_items
        FOR EACH ROW
        EXECUTE FUNCTION update_updated_at_column();
    `);
    await query(`
      DROP TRIGGER IF EXISTS update_warehouse_locations_updated_at ON warehouse_locations;
      CREATE TRIGGER update_warehouse_locations_updated_at
        BEFORE UPDATE ON warehouse_locations
        FOR EACH ROW
        EXECUTE FUNCTION update_updated_at_column();
    `);
    console.log('✅ Triggers criados/verificados');

    console.log('✅ Banco de dados inicializado com sucesso!');
  } catch (error) {
    console.error('❌ Erro ao inicializar banco de dados:', error);
    throw error;
  }
}

module.exports = { initDatabase };
