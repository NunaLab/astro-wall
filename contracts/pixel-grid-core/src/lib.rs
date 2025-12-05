//! # Astro Wall - Pixel Grid Core
//!
//! El contrato principal para la valla publicitaria descentralizada en Stellar/Soroban.
//!
//! ## Características:
//! - Compra de píxeles individuales
//! - Actualización de colores/imágenes
//! - Sistema de chunks para eficiencia
//! - Fusión de píxeles contiguos
//! - Integración con contrato de alquiler

#![no_std]

use soroban_sdk::{
    contract, contractimpl, contracttype, symbol_short,
    Address, BytesN, Env, Map, Symbol, Vec,
};

// ============================================================================
// TIPOS DE DATOS
// ============================================================================

/// Datos de un píxel individual
#[contracttype]
#[derive(Clone, Debug, PartialEq)]
pub struct Pixel {
    /// Color en formato RGB (0xRRGGBB)
    pub color: u32,
    /// Dirección del dueño
    pub owner: Address,
    /// Timestamp de última modificación
    pub last_modified: u64,
    /// Si el píxel es parte de una imagen fusionada
    pub is_merged: bool,
    /// Hash IPFS de la imagen (si aplica)
    pub image_hash: BytesN<32>,
    /// URL del enlace publicitario
    pub link_url: Symbol,
}

/// Chunk de 16x16 píxeles para optimizar storage
#[contracttype]
#[derive(Clone)]
pub struct Chunk {
    /// Colores de los 256 píxeles (16x16)
    pub colors: Vec<u32>,
    /// Mapa de ownership: índice local -> Address
    pub owners: Map<u32, Address>,
    /// Bitmap de píxeles modificados
    pub modified_count: u32,
}

/// Configuración del grid
#[contracttype]
#[derive(Clone)]
pub struct GridConfig {
    /// Ancho del grid en píxeles
    pub width: u32,
    /// Alto del grid en píxeles
    pub height: u32,
    /// Precio base por píxel en stroops
    pub base_price: i128,
    /// Fee por cambio de imagen en stroops
    pub update_fee: i128,
    /// Dirección del admin
    pub admin: Address,
    /// Contrato de rental (opcional)
    pub rental_contract: Option<Address>,
    /// Si el contrato está pausado
    pub paused: bool,
}

/// Información de fusión de píxeles
#[contracttype]
#[derive(Clone)]
pub struct MergeInfo {
    /// Coordenada X del píxel padre (esquina superior izquierda)
    pub parent_x: u32,
    /// Coordenada Y del píxel padre
    pub parent_y: u32,
    /// Ancho del área fusionada
    pub width: u32,
    /// Alto del área fusionada
    pub height: u32,
    /// Hash de la imagen grande
    pub image_hash: BytesN<32>,
}

// ============================================================================
// CLAVES DE STORAGE
// ============================================================================

const CONFIG_KEY: Symbol = symbol_short!("config");
const CHUNK_SIZE: u32 = 16;

// ============================================================================
// CONTRATO PRINCIPAL
// ============================================================================

#[contract]
pub struct PixelGridCore;

#[contractimpl]
impl PixelGridCore {
    // ========================================================================
    // INICIALIZACIÓN
    // ========================================================================

    /// Inicializa el contrato con la configuración del grid
    ///
    /// # Arguments
    /// * `admin` - Dirección del administrador
    /// * `width` - Ancho del grid (debe ser múltiplo de 16)
    /// * `height` - Alto del grid (debe ser múltiplo de 16)
    /// * `base_price` - Precio base por píxel en stroops
    pub fn initialize(
        env: Env,
        admin: Address,
        width: u32,
        height: u32,
        base_price: i128,
    ) {
        // Verificar que no esté ya inicializado
        if env.storage().instance().has(&CONFIG_KEY) {
            panic!("Already initialized");
        }

        // Validar dimensiones
        assert!(width > 0 && width <= 1000, "Invalid width");
        assert!(height > 0 && height <= 1000, "Invalid height");
        assert!(base_price > 0, "Invalid price");

        let config = GridConfig {
            width,
            height,
            base_price,
            update_fee: base_price / 10, // 10% del precio base
            admin,
            rental_contract: None,
            paused: false,
        };

        env.storage().instance().set(&CONFIG_KEY, &config);

        // Emitir evento de inicialización
        env.events().publish(
            (symbol_short!("init"),),
            (width, height, base_price),
        );
    }

    // ========================================================================
    // FUNCIONES DE COMPRA
    // ========================================================================

    /// Compra un píxel en las coordenadas especificadas
    ///
    /// # Arguments
    /// * `buyer` - Dirección del comprador
    /// * `x` - Coordenada X
    /// * `y` - Coordenada Y
    pub fn buy_pixel(env: Env, buyer: Address, x: u32, y: u32) {
        buyer.require_auth();

        let config = Self::get_config(&env);
        Self::require_not_paused(&config);
        Self::validate_coordinates(&config, x, y);

        // Verificar que el píxel no tenga dueño
        let pixel_key = Self::pixel_key(x, y);
        if env.storage().persistent().has(&pixel_key) {
            panic!("Pixel already owned");
        }

        // Calcular precio (zonas premium en el centro)
        let price = Self::calculate_price(&config, x, y);

        // TODO: Transferir pago (requiere token contract)
        // Por ahora solo registramos la compra

        // Crear píxel con valores por defecto
        let pixel = Pixel {
            color: 0xFFFFFF, // Blanco por defecto
            owner: buyer.clone(),
            last_modified: env.ledger().timestamp(),
            is_merged: false,
            image_hash: BytesN::from_array(&env, &[0u8; 32]),
            link_url: symbol_short!(""),
        };

        // Guardar píxel
        env.storage().persistent().set(&pixel_key, &pixel);

        // Extender TTL (30 días aprox)
        env.storage().persistent().extend_ttl(&pixel_key, 100_000, 500_000);

        // Actualizar chunk
        Self::update_chunk_ownership(&env, x, y, &buyer);

        // Emitir evento
        env.events().publish(
            (symbol_short!("buy"),),
            (buyer, x, y, price),
        );
    }

    /// Compra múltiples píxeles en un área rectangular
    pub fn buy_area(
        env: Env,
        buyer: Address,
        start_x: u32,
        start_y: u32,
        end_x: u32,
        end_y: u32,
    ) {
        buyer.require_auth();

        let config = Self::get_config(&env);
        Self::require_not_paused(&config);

        assert!(start_x <= end_x && start_y <= end_y, "Invalid area");
        Self::validate_coordinates(&config, end_x, end_y);

        let mut total_price: i128 = 0;
        let mut pixels_bought: u32 = 0;

        for x in start_x..=end_x {
            for y in start_y..=end_y {
                let pixel_key = Self::pixel_key(x, y);

                if !env.storage().persistent().has(&pixel_key) {
                    let price = Self::calculate_price(&config, x, y);
                    total_price += price;

                    let pixel = Pixel {
                        color: 0xFFFFFF,
                        owner: buyer.clone(),
                        last_modified: env.ledger().timestamp(),
                        is_merged: false,
                        image_hash: BytesN::from_array(&env, &[0u8; 32]),
                        link_url: symbol_short!(""),
                    };

                    env.storage().persistent().set(&pixel_key, &pixel);
                    env.storage().persistent().extend_ttl(&pixel_key, 100_000, 500_000);

                    Self::update_chunk_ownership(&env, x, y, &buyer);
                    pixels_bought += 1;
                }
            }
        }

        assert!(pixels_bought > 0, "No pixels available in area");

        env.events().publish(
            (symbol_short!("buy_area"),),
            (buyer, start_x, start_y, end_x, end_y, pixels_bought, total_price),
        );
    }

    // ========================================================================
    // FUNCIONES DE MODIFICACIÓN
    // ========================================================================

    /// Cambia el color de un píxel
    pub fn set_color(env: Env, caller: Address, x: u32, y: u32, color: u32) {
        caller.require_auth();

        let config = Self::get_config(&env);
        Self::require_not_paused(&config);
        Self::validate_coordinates(&config, x, y);

        let pixel_key = Self::pixel_key(x, y);
        let mut pixel: Pixel = env.storage().persistent().get(&pixel_key)
            .expect("Pixel not found");

        // Verificar autorización (dueño o renter válido)
        Self::require_pixel_auth(&env, &config, &caller, &pixel);

        // Actualizar color
        pixel.color = color;
        pixel.last_modified = env.ledger().timestamp();

        env.storage().persistent().set(&pixel_key, &pixel);
        env.storage().persistent().extend_ttl(&pixel_key, 100_000, 500_000);

        env.events().publish(
            (symbol_short!("set_color"),),
            (caller, x, y, color),
        );
    }

    /// Establece imagen y link para un píxel o área fusionada
    pub fn set_image(
        env: Env,
        caller: Address,
        x: u32,
        y: u32,
        image_hash: BytesN<32>,
        link_url: Symbol,
    ) {
        caller.require_auth();

        let config = Self::get_config(&env);
        Self::require_not_paused(&config);
        Self::validate_coordinates(&config, x, y);

        let pixel_key = Self::pixel_key(x, y);
        let mut pixel: Pixel = env.storage().persistent().get(&pixel_key)
            .expect("Pixel not found");

        Self::require_pixel_auth(&env, &config, &caller, &pixel);

        pixel.image_hash = image_hash.clone();
        pixel.link_url = link_url.clone();
        pixel.last_modified = env.ledger().timestamp();

        env.storage().persistent().set(&pixel_key, &pixel);
        env.storage().persistent().extend_ttl(&pixel_key, 100_000, 500_000);

        env.events().publish(
            (symbol_short!("set_image"),),
            (caller, x, y, image_hash),
        );
    }

    /// Fusiona píxeles contiguos para una imagen grande
    pub fn merge_pixels(
        env: Env,
        caller: Address,
        start_x: u32,
        start_y: u32,
        width: u32,
        height: u32,
        image_hash: BytesN<32>,
    ) {
        caller.require_auth();

        let config = Self::get_config(&env);
        Self::require_not_paused(&config);

        let end_x = start_x + width - 1;
        let end_y = start_y + height - 1;
        Self::validate_coordinates(&config, end_x, end_y);

        // Verificar que el caller es dueño de todos los píxeles
        for x in start_x..=end_x {
            for y in start_y..=end_y {
                let pixel_key = Self::pixel_key(x, y);
                let pixel: Pixel = env.storage().persistent().get(&pixel_key)
                    .expect("All pixels must be owned");

                if pixel.owner != caller {
                    panic!("Must own all pixels to merge");
                }
            }
        }

        // Marcar todos los píxeles como fusionados
        for x in start_x..=end_x {
            for y in start_y..=end_y {
                let pixel_key = Self::pixel_key(x, y);
                let mut pixel: Pixel = env.storage().persistent().get(&pixel_key).unwrap();

                pixel.is_merged = true;
                pixel.last_modified = env.ledger().timestamp();

                // El píxel padre guarda la imagen
                if x == start_x && y == start_y {
                    pixel.image_hash = image_hash.clone();
                }

                env.storage().persistent().set(&pixel_key, &pixel);
                env.storage().persistent().extend_ttl(&pixel_key, 100_000, 500_000);
            }
        }

        // Guardar info de merge
        let merge_key = (symbol_short!("merge"), start_x, start_y);
        let merge_info = MergeInfo {
            parent_x: start_x,
            parent_y: start_y,
            width,
            height,
            image_hash: image_hash.clone(),
        };

        env.storage().persistent().set(&merge_key, &merge_info);
        env.storage().persistent().extend_ttl(&merge_key, 100_000, 500_000);

        env.events().publish(
            (symbol_short!("merge"),),
            (caller, start_x, start_y, width, height, image_hash),
        );
    }

    // ========================================================================
    // FUNCIONES DE LECTURA
    // ========================================================================

    /// Obtiene los datos de un píxel
    pub fn get_pixel(env: Env, x: u32, y: u32) -> Option<Pixel> {
        let config = Self::get_config(&env);
        Self::validate_coordinates(&config, x, y);

        let pixel_key = Self::pixel_key(x, y);
        env.storage().persistent().get(&pixel_key)
    }

    /// Obtiene el dueño de un píxel
    pub fn get_owner(env: Env, x: u32, y: u32) -> Option<Address> {
        Self::get_pixel(env, x, y).map(|p| p.owner)
    }

    /// Obtiene la configuración del grid
    pub fn get_grid_config(env: Env) -> GridConfig {
        Self::get_config(&env)
    }

    /// Calcula el precio de un píxel según su ubicación
    pub fn get_pixel_price(env: Env, x: u32, y: u32) -> i128 {
        let config = Self::get_config(&env);
        Self::validate_coordinates(&config, x, y);
        Self::calculate_price(&config, x, y)
    }

    /// Obtiene info de fusión si existe
    pub fn get_merge_info(env: Env, x: u32, y: u32) -> Option<MergeInfo> {
        let merge_key = (symbol_short!("merge"), x, y);
        env.storage().persistent().get(&merge_key)
    }

    // ========================================================================
    // FUNCIONES DE ADMIN
    // ========================================================================

    /// Actualiza la configuración (solo admin)
    pub fn update_config(
        env: Env,
        admin: Address,
        base_price: Option<i128>,
        update_fee: Option<i128>,
        rental_contract: Option<Address>,
    ) {
        admin.require_auth();

        let mut config = Self::get_config(&env);
        assert!(config.admin == admin, "Not admin");

        if let Some(price) = base_price {
            config.base_price = price;
        }
        if let Some(fee) = update_fee {
            config.update_fee = fee;
        }
        if let Some(rental) = rental_contract {
            config.rental_contract = Some(rental);
        }

        env.storage().instance().set(&CONFIG_KEY, &config);
    }

    /// Pausa/despausa el contrato
    pub fn set_paused(env: Env, admin: Address, paused: bool) {
        admin.require_auth();

        let mut config = Self::get_config(&env);
        assert!(config.admin == admin, "Not admin");

        config.paused = paused;
        env.storage().instance().set(&CONFIG_KEY, &config);

        env.events().publish(
            (symbol_short!("paused"),),
            (paused,),
        );
    }

    /// Actualiza el bytecode del contrato (upgrade)
    pub fn upgrade(env: Env, admin: Address, new_wasm_hash: BytesN<32>) {
        admin.require_auth();

        let config = Self::get_config(&env);
        assert!(config.admin == admin, "Not admin");

        env.deployer().update_current_contract_wasm(new_wasm_hash);
    }

    /// Transfiere admin a nueva dirección
    pub fn transfer_admin(env: Env, current_admin: Address, new_admin: Address) {
        current_admin.require_auth();

        let mut config = Self::get_config(&env);
        assert!(config.admin == current_admin, "Not admin");

        config.admin = new_admin.clone();
        env.storage().instance().set(&CONFIG_KEY, &config);

        env.events().publish(
            (symbol_short!("admin"),),
            (new_admin,),
        );
    }

    // ========================================================================
    // FUNCIONES INTERNAS
    // ========================================================================

    fn get_config(env: &Env) -> GridConfig {
        env.storage().instance().get(&CONFIG_KEY)
            .expect("Not initialized")
    }

    fn require_not_paused(config: &GridConfig) {
        assert!(!config.paused, "Contract is paused");
    }

    fn validate_coordinates(config: &GridConfig, x: u32, y: u32) {
        assert!(x < config.width, "X out of bounds");
        assert!(y < config.height, "Y out of bounds");
    }

    fn pixel_key(x: u32, y: u32) -> (Symbol, u32, u32) {
        (symbol_short!("pixel"), x, y)
    }

    fn chunk_key(chunk_x: u32, chunk_y: u32) -> (Symbol, u32, u32) {
        (symbol_short!("chunk"), chunk_x, chunk_y)
    }

    fn calculate_price(config: &GridConfig, x: u32, y: u32) -> i128 {
        // Calcular distancia al centro
        let center_x = config.width / 2;
        let center_y = config.height / 2;

        let dx = if x > center_x { x - center_x } else { center_x - x };
        let dy = if y > center_y { y - center_y } else { center_y - y };
        let distance = dx + dy;

        // Zona premium (centro 20%): 3x precio
        // Zona media (20-50%): 1.5x precio
        // Zona exterior: 1x precio

        let max_distance = (config.width + config.height) / 2;
        let relative_distance = (distance * 100) / max_distance;

        if relative_distance < 20 {
            config.base_price * 3
        } else if relative_distance < 50 {
            (config.base_price * 3) / 2
        } else {
            config.base_price
        }
    }

    fn require_pixel_auth(
        _env: &Env,
        _config: &GridConfig,
        caller: &Address,
        pixel: &Pixel,
    ) {
        // Verificar si es el dueño
        if pixel.owner == *caller {
            return;
        }

        // TODO: Verificar con contrato de rental si hay renter válido
        // if let Some(rental_addr) = &config.rental_contract {
        //     let rental_client = PixelGridRentalClient::new(env, rental_addr);
        //     let authorized = rental_client.get_authorized_user(...);
        //     if authorized == *caller {
        //         return;
        //     }
        // }

        panic!("Not authorized");
    }

    fn update_chunk_ownership(env: &Env, x: u32, y: u32, owner: &Address) {
        let chunk_x = x / CHUNK_SIZE;
        let chunk_y = y / CHUNK_SIZE;
        let chunk_key = Self::chunk_key(chunk_x, chunk_y);

        let local_index = (y % CHUNK_SIZE) * CHUNK_SIZE + (x % CHUNK_SIZE);

        let mut chunk: Chunk = env.storage().persistent().get(&chunk_key)
            .unwrap_or_else(|| Chunk {
                colors: Vec::new(env),
                owners: Map::new(env),
                modified_count: 0,
            });

        chunk.owners.set(local_index, owner.clone());
        chunk.modified_count += 1;

        env.storage().persistent().set(&chunk_key, &chunk);
        env.storage().persistent().extend_ttl(&chunk_key, 100_000, 500_000);
    }
}

// ============================================================================
// TESTS
// ============================================================================

#[cfg(test)]
mod test {
    use super::*;
    use soroban_sdk::testutils::Address as _;

    #[test]
    fn test_initialize() {
        let env = Env::default();
        let contract_id = env.register_contract(None, PixelGridCore);
        let client = PixelGridCoreClient::new(&env, &contract_id);

        let admin = Address::generate(&env);

        client.initialize(&admin, &200, &200, &1_000_000);

        let config = client.get_grid_config();
        assert_eq!(config.width, 200);
        assert_eq!(config.height, 200);
        assert_eq!(config.base_price, 1_000_000);
        assert_eq!(config.admin, admin);
    }

    #[test]
    fn test_buy_and_set_pixel() {
        let env = Env::default();
        env.mock_all_auths();

        let contract_id = env.register_contract(None, PixelGridCore);
        let client = PixelGridCoreClient::new(&env, &contract_id);

        let admin = Address::generate(&env);
        let buyer = Address::generate(&env);

        client.initialize(&admin, &200, &200, &1_000_000);

        // Comprar píxel
        client.buy_pixel(&buyer, &100, &100);

        // Verificar ownership
        let owner = client.get_owner(&100, &100);
        assert_eq!(owner, Some(buyer.clone()));

        // Cambiar color
        client.set_color(&buyer, &100, &100, &0xFF0000);

        // Verificar color
        let pixel = client.get_pixel(&100, &100);
        assert!(pixel.is_some());
        assert_eq!(pixel.unwrap().color, 0xFF0000);
    }

    #[test]
    fn test_premium_pricing() {
        let env = Env::default();
        let contract_id = env.register_contract(None, PixelGridCore);
        let client = PixelGridCoreClient::new(&env, &contract_id);

        let admin = Address::generate(&env);
        client.initialize(&admin, &200, &200, &1_000_000);

        // Centro (premium): 3x
        let center_price = client.get_pixel_price(&100, &100);
        assert_eq!(center_price, 3_000_000);

        // Exterior: 1x
        let edge_price = client.get_pixel_price(&0, &0);
        assert_eq!(edge_price, 1_000_000);
    }

    #[test]
    #[should_panic(expected = "Pixel already owned")]
    fn test_cannot_buy_owned_pixel() {
        let env = Env::default();
        env.mock_all_auths();

        let contract_id = env.register_contract(None, PixelGridCore);
        let client = PixelGridCoreClient::new(&env, &contract_id);

        let admin = Address::generate(&env);
        let buyer1 = Address::generate(&env);
        let buyer2 = Address::generate(&env);

        client.initialize(&admin, &200, &200, &1_000_000);

        client.buy_pixel(&buyer1, &50, &50);
        client.buy_pixel(&buyer2, &50, &50); // Debe fallar
    }

    #[test]
    #[should_panic(expected = "Not authorized")]
    fn test_unauthorized_set_color() {
        let env = Env::default();
        env.mock_all_auths();

        let contract_id = env.register_contract(None, PixelGridCore);
        let client = PixelGridCoreClient::new(&env, &contract_id);

        let admin = Address::generate(&env);
        let owner = Address::generate(&env);
        let attacker = Address::generate(&env);

        client.initialize(&admin, &200, &200, &1_000_000);
        client.buy_pixel(&owner, &50, &50);

        // Atacante intenta modificar
        client.set_color(&attacker, &50, &50, &0xFF0000);
    }

    #[test]
    fn test_merge_pixels() {
        let env = Env::default();
        env.mock_all_auths();

        let contract_id = env.register_contract(None, PixelGridCore);
        let client = PixelGridCoreClient::new(&env, &contract_id);

        let admin = Address::generate(&env);
        let owner = Address::generate(&env);

        client.initialize(&admin, &200, &200, &1_000_000);

        // Comprar área 4x4
        client.buy_area(&owner, &10, &10, &13, &13);

        // Fusionar
        let image_hash = BytesN::from_array(&env, &[1u8; 32]);
        client.merge_pixels(&owner, &10, &10, &4, &4, &image_hash);

        // Verificar fusión
        let merge_info = client.get_merge_info(&10, &10);
        assert!(merge_info.is_some());

        let info = merge_info.unwrap();
        assert_eq!(info.width, 4);
        assert_eq!(info.height, 4);
    }
}
