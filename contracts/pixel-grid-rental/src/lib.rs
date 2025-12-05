//! # Astro Wall - Pixel Grid Rental
//!
//! Sistema de alquiler de píxeles inspirado en ERC-4907.
//! Permite a los propietarios alquilar sus píxeles a terceros
//! por períodos de tiempo definidos.
//!
//! ## Características:
//! - Listado de píxeles para alquiler
//! - Alquiler con escrow automático
//! - Expiración automática (no requiere tx)
//! - Sistema de disputas básico

#![no_std]

use soroban_sdk::{
    contract, contractimpl, contracttype, symbol_short,
    Address, Env, Symbol,
};

// ============================================================================
// TIPOS DE DATOS
// ============================================================================

/// Información de un alquiler activo
#[contracttype]
#[derive(Clone, Debug, PartialEq)]
pub struct RentalInfo {
    /// Dirección del arrendatario (renter)
    pub renter: Address,
    /// Dirección del propietario
    pub owner: Address,
    /// Timestamp de expiración
    pub expires: u64,
    /// Monto pagado (en stroops)
    pub amount_paid: i128,
    /// Si está en disputa
    pub disputed: bool,
}

/// Listado de un píxel disponible para alquiler
#[contracttype]
#[derive(Clone, Debug)]
pub struct RentalListing {
    /// Propietario del píxel
    pub owner: Address,
    /// Precio por día (en stroops)
    pub price_per_day: i128,
    /// Duración mínima (en segundos)
    pub min_duration: u64,
    /// Duración máxima (en segundos)
    pub max_duration: u64,
    /// Si está activo el listado
    pub active: bool,
}

/// Configuración del contrato de rental
#[contracttype]
#[derive(Clone)]
pub struct RentalConfig {
    /// Admin del contrato
    pub admin: Address,
    /// Dirección del contrato principal de píxeles
    pub pixel_grid_contract: Address,
    /// Fee del protocolo (porcentaje * 100, ej: 500 = 5%)
    pub protocol_fee_bps: u32,
    /// Depósito de seguridad requerido (porcentaje * 100)
    pub security_deposit_bps: u32,
    /// Si el contrato está pausado
    pub paused: bool,
}

// ============================================================================
// CONSTANTES
// ============================================================================

const CONFIG_KEY: Symbol = symbol_short!("config");
const SECONDS_PER_DAY: u64 = 86400;

// ============================================================================
// CONTRATO DE RENTAL
// ============================================================================

#[contract]
pub struct PixelGridRental;

#[contractimpl]
impl PixelGridRental {
    // ========================================================================
    // INICIALIZACIÓN
    // ========================================================================

    /// Inicializa el contrato de rental
    pub fn initialize(
        env: Env,
        admin: Address,
        pixel_grid_contract: Address,
        protocol_fee_bps: u32,
    ) {
        if env.storage().instance().has(&CONFIG_KEY) {
            panic!("Already initialized");
        }

        assert!(protocol_fee_bps <= 1000, "Fee too high"); // Max 10%

        let config = RentalConfig {
            admin,
            pixel_grid_contract,
            protocol_fee_bps,
            security_deposit_bps: 1000, // 10% de depósito por defecto
            paused: false,
        };

        env.storage().instance().set(&CONFIG_KEY, &config);
    }

    // ========================================================================
    // FUNCIONES DE LISTADO
    // ========================================================================

    /// Lista un píxel para alquiler
    pub fn list_for_rent(
        env: Env,
        owner: Address,
        x: u32,
        y: u32,
        price_per_day: i128,
        min_duration: u64,
        max_duration: u64,
    ) {
        owner.require_auth();

        let config = Self::get_config(&env);
        Self::require_not_paused(&config);

        // TODO: Verificar ownership en el contrato principal
        // let pixel_client = PixelGridCoreClient::new(&env, &config.pixel_grid_contract);
        // let pixel_owner = pixel_client.get_owner(&x, &y);
        // assert!(pixel_owner == Some(owner.clone()), "Not pixel owner");

        assert!(price_per_day > 0, "Invalid price");
        assert!(min_duration >= SECONDS_PER_DAY, "Min 1 day");
        assert!(max_duration >= min_duration, "Invalid duration range");
        assert!(max_duration <= 30 * SECONDS_PER_DAY, "Max 30 days");

        let listing = RentalListing {
            owner: owner.clone(),
            price_per_day,
            min_duration,
            max_duration,
            active: true,
        };

        let listing_key = Self::listing_key(x, y);
        env.storage().persistent().set(&listing_key, &listing);
        env.storage().persistent().extend_ttl(&listing_key, 50_000, 200_000);

        env.events().publish(
            (symbol_short!("list"),),
            (owner, x, y, price_per_day),
        );
    }

    /// Desactiva un listado
    pub fn unlist(env: Env, owner: Address, x: u32, y: u32) {
        owner.require_auth();

        let listing_key = Self::listing_key(x, y);
        let mut listing: RentalListing = env.storage().persistent().get(&listing_key)
            .expect("Listing not found");

        assert!(listing.owner == owner, "Not listing owner");

        listing.active = false;
        env.storage().persistent().set(&listing_key, &listing);

        env.events().publish(
            (symbol_short!("unlist"),),
            (owner, x, y),
        );
    }

    // ========================================================================
    // FUNCIONES DE ALQUILER
    // ========================================================================

    /// Alquila un píxel de un listado existente
    pub fn rent(
        env: Env,
        renter: Address,
        x: u32,
        y: u32,
        duration: u64,
    ) {
        renter.require_auth();

        let config = Self::get_config(&env);
        Self::require_not_paused(&config);

        // Verificar que no haya un alquiler activo
        let rental_key = Self::rental_key(x, y);
        if let Some(existing) = env.storage().persistent().get::<_, RentalInfo>(&rental_key) {
            assert!(existing.expires < env.ledger().timestamp(), "Already rented");
        }

        // Obtener listado
        let listing_key = Self::listing_key(x, y);
        let listing: RentalListing = env.storage().persistent().get(&listing_key)
            .expect("Listing not found");

        assert!(listing.active, "Listing not active");
        assert!(duration >= listing.min_duration, "Duration too short");
        assert!(duration <= listing.max_duration, "Duration too long");
        assert!(renter != listing.owner, "Cannot rent own pixel");

        // Calcular precio total
        let days = (duration + SECONDS_PER_DAY - 1) / SECONDS_PER_DAY; // Redondear arriba
        let total_price = listing.price_per_day * (days as i128);

        // Calcular fees
        let protocol_fee = (total_price * (config.protocol_fee_bps as i128)) / 10000;
        let _owner_payment = total_price - protocol_fee;

        // TODO: Transferir pagos con token contract
        // let token_client = token::Client::new(&env, &payment_token);
        // token_client.transfer(&renter, &listing.owner, &owner_payment);
        // token_client.transfer(&renter, &config.admin, &protocol_fee);

        // Crear rental
        let rental = RentalInfo {
            renter: renter.clone(),
            owner: listing.owner.clone(),
            expires: env.ledger().timestamp() + duration,
            amount_paid: total_price,
            disputed: false,
        };

        env.storage().persistent().set(&rental_key, &rental);
        env.storage().persistent().extend_ttl(&rental_key, 50_000, 200_000);

        env.events().publish(
            (symbol_short!("rent"),),
            (renter, x, y, duration, total_price),
        );
    }

    /// Finaliza un alquiler expirado (opcional, para limpiar storage)
    pub fn finalize_rental(env: Env, x: u32, y: u32) {
        let rental_key = Self::rental_key(x, y);
        let rental: RentalInfo = env.storage().persistent().get(&rental_key)
            .expect("No active rental");

        assert!(env.ledger().timestamp() >= rental.expires, "Rental not expired");
        assert!(!rental.disputed, "Rental is disputed");

        // Eliminar rental expirado
        env.storage().persistent().remove(&rental_key);

        env.events().publish(
            (symbol_short!("finalize"),),
            (x, y),
        );
    }

    // ========================================================================
    // FUNCIONES DE CONSULTA
    // ========================================================================

    /// Obtiene el usuario autorizado para un píxel (owner o renter activo)
    pub fn get_authorized_user(env: Env, x: u32, y: u32) -> Option<Address> {
        let rental_key = Self::rental_key(x, y);

        if let Some(rental) = env.storage().persistent().get::<_, RentalInfo>(&rental_key) {
            if rental.expires > env.ledger().timestamp() && !rental.disputed {
                return Some(rental.renter);
            }
        }

        // No hay alquiler activo, retornar None (el owner se consulta en PixelGridCore)
        None
    }

    /// Verifica si un píxel está alquilado actualmente
    pub fn is_rented(env: Env, x: u32, y: u32) -> bool {
        Self::get_authorized_user(env, x, y).is_some()
    }

    /// Obtiene información del alquiler activo
    pub fn get_rental_info(env: Env, x: u32, y: u32) -> Option<RentalInfo> {
        let rental_key = Self::rental_key(x, y);
        let rental: Option<RentalInfo> = env.storage().persistent().get(&rental_key);

        rental.filter(|r| r.expires > env.ledger().timestamp())
    }

    /// Obtiene el listado de un píxel
    pub fn get_listing(env: Env, x: u32, y: u32) -> Option<RentalListing> {
        let listing_key = Self::listing_key(x, y);
        env.storage().persistent().get(&listing_key)
    }

    /// Calcula el precio de un alquiler
    pub fn calculate_rental_price(
        env: Env,
        x: u32,
        y: u32,
        duration: u64,
    ) -> Option<i128> {
        let listing = Self::get_listing(env, x, y)?;

        if !listing.active {
            return None;
        }

        let days = (duration + SECONDS_PER_DAY - 1) / SECONDS_PER_DAY;
        Some(listing.price_per_day * (days as i128))
    }

    /// Obtiene la configuración
    pub fn get_config_info(env: Env) -> RentalConfig {
        Self::get_config(&env)
    }

    // ========================================================================
    // FUNCIONES DE DISPUTA
    // ========================================================================

    /// Inicia una disputa (solo owner o renter)
    pub fn dispute(env: Env, disputer: Address, x: u32, y: u32) {
        disputer.require_auth();

        let rental_key = Self::rental_key(x, y);
        let mut rental: RentalInfo = env.storage().persistent().get(&rental_key)
            .expect("No active rental");

        assert!(
            disputer == rental.renter || disputer == rental.owner,
            "Only parties can dispute"
        );
        assert!(!rental.disputed, "Already disputed");
        assert!(rental.expires > env.ledger().timestamp(), "Rental expired");

        rental.disputed = true;
        env.storage().persistent().set(&rental_key, &rental);

        env.events().publish(
            (symbol_short!("dispute"),),
            (disputer, x, y),
        );
    }

    /// Resuelve una disputa (solo admin)
    pub fn resolve_dispute(
        env: Env,
        admin: Address,
        x: u32,
        y: u32,
        refund_renter: bool,
    ) {
        admin.require_auth();

        let config = Self::get_config(&env);
        assert!(config.admin == admin, "Not admin");

        let rental_key = Self::rental_key(x, y);
        let rental: RentalInfo = env.storage().persistent().get(&rental_key)
            .expect("No active rental");

        assert!(rental.disputed, "Not disputed");

        // TODO: Procesar reembolso o pago según la resolución
        // if refund_renter {
        //     // Reembolsar al renter
        // } else {
        //     // Pagar al owner
        // }

        // Eliminar rental
        env.storage().persistent().remove(&rental_key);

        env.events().publish(
            (symbol_short!("resolve"),),
            (x, y, refund_renter),
        );
    }

    // ========================================================================
    // FUNCIONES DE ADMIN
    // ========================================================================

    /// Actualiza el fee del protocolo
    pub fn update_protocol_fee(env: Env, admin: Address, new_fee_bps: u32) {
        admin.require_auth();

        let mut config = Self::get_config(&env);
        assert!(config.admin == admin, "Not admin");
        assert!(new_fee_bps <= 1000, "Fee too high");

        config.protocol_fee_bps = new_fee_bps;
        env.storage().instance().set(&CONFIG_KEY, &config);
    }

    /// Pausa/despausa el contrato
    pub fn set_paused(env: Env, admin: Address, paused: bool) {
        admin.require_auth();

        let mut config = Self::get_config(&env);
        assert!(config.admin == admin, "Not admin");

        config.paused = paused;
        env.storage().instance().set(&CONFIG_KEY, &config);
    }

    // ========================================================================
    // FUNCIONES INTERNAS
    // ========================================================================

    fn get_config(env: &Env) -> RentalConfig {
        env.storage().instance().get(&CONFIG_KEY)
            .expect("Not initialized")
    }

    fn require_not_paused(config: &RentalConfig) {
        assert!(!config.paused, "Contract is paused");
    }

    fn listing_key(x: u32, y: u32) -> (Symbol, u32, u32) {
        (symbol_short!("listing"), x, y)
    }

    fn rental_key(x: u32, y: u32) -> (Symbol, u32, u32) {
        (symbol_short!("rental"), x, y)
    }
}

// ============================================================================
// TESTS
// ============================================================================

#[cfg(test)]
mod test {
    use super::*;
    use soroban_sdk::testutils::{Address as _, Ledger as _};

    #[test]
    fn test_initialize() {
        let env = Env::default();
        let contract_id = env.register_contract(None, PixelGridRental);
        let client = PixelGridRentalClient::new(&env, &contract_id);

        let admin = Address::generate(&env);
        let pixel_contract = Address::generate(&env);

        client.initialize(&admin, &pixel_contract, &500); // 5% fee

        let config = client.get_config_info();
        assert_eq!(config.protocol_fee_bps, 500);
    }

    #[test]
    fn test_list_and_rent() {
        let env = Env::default();
        env.mock_all_auths();

        let contract_id = env.register_contract(None, PixelGridRental);
        let client = PixelGridRentalClient::new(&env, &contract_id);

        let admin = Address::generate(&env);
        let pixel_contract = Address::generate(&env);
        let owner = Address::generate(&env);
        let renter = Address::generate(&env);

        client.initialize(&admin, &pixel_contract, &500);

        // Listar píxel
        client.list_for_rent(
            &owner,
            &50,
            &50,
            &1_000_000, // 1 XLM por día
            &86400,     // Min 1 día
            &604800,    // Max 7 días
        );

        // Verificar listado
        let listing = client.get_listing(&50, &50);
        assert!(listing.is_some());
        assert_eq!(listing.unwrap().price_per_day, 1_000_000);

        // Alquilar
        client.rent(&renter, &50, &50, &259200); // 3 días

        // Verificar alquiler
        assert!(client.is_rented(&50, &50));

        let authorized = client.get_authorized_user(&50, &50);
        assert_eq!(authorized, Some(renter));
    }

    #[test]
    fn test_rental_expiry() {
        let env = Env::default();
        env.mock_all_auths();

        let contract_id = env.register_contract(None, PixelGridRental);
        let client = PixelGridRentalClient::new(&env, &contract_id);

        let admin = Address::generate(&env);
        let pixel_contract = Address::generate(&env);
        let owner = Address::generate(&env);
        let renter = Address::generate(&env);

        client.initialize(&admin, &pixel_contract, &500);

        client.list_for_rent(
            &owner,
            &50,
            &50,
            &1_000_000,
            &86400,
            &604800,
        );

        client.rent(&renter, &50, &50, &86400); // 1 día

        // Avanzar tiempo más allá de la expiración
        env.ledger().set_timestamp(env.ledger().timestamp() + 86401);

        // Ya no debe estar alquilado
        assert!(!client.is_rented(&50, &50));
        assert_eq!(client.get_authorized_user(&50, &50), None);
    }

    #[test]
    fn test_calculate_price() {
        let env = Env::default();
        env.mock_all_auths();

        let contract_id = env.register_contract(None, PixelGridRental);
        let client = PixelGridRentalClient::new(&env, &contract_id);

        let admin = Address::generate(&env);
        let pixel_contract = Address::generate(&env);
        let owner = Address::generate(&env);

        client.initialize(&admin, &pixel_contract, &500);

        client.list_for_rent(
            &owner,
            &50,
            &50,
            &1_000_000, // 1 XLM por día
            &86400,
            &604800,
        );

        // 3 días = 3 XLM
        let price = client.calculate_rental_price(&50, &50, &259200);
        assert_eq!(price, Some(3_000_000));

        // 1.5 días se redondea a 2 días = 2 XLM
        let price_partial = client.calculate_rental_price(&50, &50, &129600);
        assert_eq!(price_partial, Some(2_000_000));
    }
}
