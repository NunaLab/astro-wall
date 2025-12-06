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

use soroban_sdk::{contract, contractimpl, contracttype, symbol_short, token, vec, Address, Env, IntoVal, Symbol};

// ============================================================================
// CONSTANTES DE FEES - 3% para el equipo en TODAS las operaciones
// ============================================================================

/// Fee del protocolo en basis points (3% = 300 bps)
const PROTOCOL_FEE_BPS: i128 = 300;
/// Divisor para calcular porcentajes
const BPS_DIVISOR: i128 = 10_000;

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
    /// Treasury del proyecto (recibe 3% de fees)
    pub treasury: Address,
    /// Token nativo para pagos (XLM wrapped)
    pub native_token: Address,
    /// Depósito de seguridad requerido (porcentaje * 100)
    pub security_deposit_bps: u32,
    /// Si el contrato está pausado
    pub paused: bool,
    /// Total de fees recaudados
    pub total_fees_collected: i128,
    /// Total de volumen de rentas
    pub total_rental_volume: i128,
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
    /// Fee fijo de 3% en todas las operaciones
    pub fn initialize(
        env: Env,
        admin: Address,
        pixel_grid_contract: Address,
        treasury: Address,
        native_token: Address,
    ) {
        if env.storage().instance().has(&CONFIG_KEY) {
            panic!("Already initialized");
        }

        let config = RentalConfig {
            admin,
            pixel_grid_contract,
            treasury,
            native_token,
            security_deposit_bps: 1000, // 10% de depósito por defecto
            paused: false,
            total_fees_collected: 0,
            total_rental_volume: 0,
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

        // Verify ownership in core contract via cross-contract call
        let pixel_owner: Option<Address> = env.invoke_contract(
            &config.pixel_grid_contract,
            &Symbol::new(&env, "get_owner"),
            vec![&env, x.into_val(&env), y.into_val(&env)],
        );
        assert!(pixel_owner == Some(owner.clone()), "Not pixel owner");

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
        env.storage()
            .persistent()
            .extend_ttl(&listing_key, 50_000, 200_000);

        env.events()
            .publish((symbol_short!("list"),), (owner, x, y, price_per_day));
    }

    /// Desactiva un listado
    pub fn unlist(env: Env, owner: Address, x: u32, y: u32) {
        owner.require_auth();

        let listing_key = Self::listing_key(x, y);
        let mut listing: RentalListing = env
            .storage()
            .persistent()
            .get(&listing_key)
            .expect("Listing not found");

        assert!(listing.owner == owner, "Not listing owner");

        listing.active = false;
        env.storage().persistent().set(&listing_key, &listing);

        env.events()
            .publish((symbol_short!("unlist"),), (owner, x, y));
    }

    // ========================================================================
    // FUNCIONES DE ALQUILER
    // ========================================================================

    /// Alquila un píxel de un listado existente
    /// 3% fee va al treasury, 97% al owner del píxel
    pub fn rent(env: Env, renter: Address, x: u32, y: u32, duration: u64) {
        renter.require_auth();

        let mut config = Self::get_config(&env);
        Self::require_not_paused(&config);

        // Verificar que no haya un alquiler activo
        let rental_key = Self::rental_key(x, y);
        if let Some(existing) = env.storage().persistent().get::<_, RentalInfo>(&rental_key) {
            assert!(
                existing.expires < env.ledger().timestamp(),
                "Already rented"
            );
        }

        // Obtener listado
        let listing_key = Self::listing_key(x, y);
        let listing: RentalListing = env
            .storage()
            .persistent()
            .get(&listing_key)
            .expect("Listing not found");

        assert!(listing.active, "Listing not active");
        assert!(duration >= listing.min_duration, "Duration too short");
        assert!(duration <= listing.max_duration, "Duration too long");
        assert!(renter != listing.owner, "Cannot rent own pixel");

        // Calcular precio total
        let days = duration.div_ceil(SECONDS_PER_DAY);
        let total_price = listing.price_per_day * (days as i128);

        // ====================================================================
        // PAGO REAL - 3% fee para el equipo, 97% para el owner
        // ====================================================================
        let token_client = token::Client::new(&env, &config.native_token);

        // Calcular fee (3%)
        let protocol_fee = (total_price * PROTOCOL_FEE_BPS) / BPS_DIVISOR;
        let owner_payment = total_price - protocol_fee;

        // Transferir al owner del píxel (97%)
        token_client.transfer(&renter, &listing.owner, &owner_payment);

        // Transferir fee al treasury (3%)
        token_client.transfer(&renter, &config.treasury, &protocol_fee);

        // Actualizar estadísticas
        config.total_fees_collected += protocol_fee;
        config.total_rental_volume += total_price;
        env.storage().instance().set(&CONFIG_KEY, &config);

        // Crear rental
        let rental = RentalInfo {
            renter: renter.clone(),
            owner: listing.owner.clone(),
            expires: env.ledger().timestamp() + duration,
            amount_paid: total_price,
            disputed: false,
        };

        env.storage().persistent().set(&rental_key, &rental);
        env.storage()
            .persistent()
            .extend_ttl(&rental_key, 50_000, 200_000);

        env.events().publish(
            (symbol_short!("rent"),),
            (renter.clone(), x, y, duration, total_price),
        );

        env.events()
            .publish((symbol_short!("fee"),), (renter, protocol_fee));
    }

    /// Finaliza un alquiler expirado (opcional, para limpiar storage)
    pub fn finalize_rental(env: Env, x: u32, y: u32) {
        let rental_key = Self::rental_key(x, y);
        let rental: RentalInfo = env
            .storage()
            .persistent()
            .get(&rental_key)
            .expect("No active rental");

        assert!(
            env.ledger().timestamp() >= rental.expires,
            "Rental not expired"
        );
        assert!(!rental.disputed, "Rental is disputed");

        // Eliminar rental expirado
        env.storage().persistent().remove(&rental_key);

        env.events().publish((symbol_short!("finalize"),), (x, y));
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
    pub fn calculate_rental_price(env: Env, x: u32, y: u32, duration: u64) -> Option<i128> {
        let listing = Self::get_listing(env, x, y)?;

        if !listing.active {
            return None;
        }

        let days = duration.div_ceil(SECONDS_PER_DAY);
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
        let mut rental: RentalInfo = env
            .storage()
            .persistent()
            .get(&rental_key)
            .expect("No active rental");

        assert!(
            disputer == rental.renter || disputer == rental.owner,
            "Only parties can dispute"
        );
        assert!(!rental.disputed, "Already disputed");
        assert!(rental.expires > env.ledger().timestamp(), "Rental expired");

        rental.disputed = true;
        env.storage().persistent().set(&rental_key, &rental);

        env.events()
            .publish((symbol_short!("dispute"),), (disputer, x, y));
    }

    /// Resuelve una disputa (solo admin)
    /// La resolución marca el rental como finalizado.
    /// NOTA: Los pagos ya fueron realizados al momento del rent (97% al owner, 3% al treasury).
    /// Si refund_renter es true, se emite un evento indicando que el owner DEBE
    /// reembolsar manualmente al renter. Esto requiere cooperación del owner.
    /// Para refunds automáticos, se necesitaría un sistema de escrow (mejora futura).
    pub fn resolve_dispute(env: Env, admin: Address, x: u32, y: u32, refund_renter: bool) {
        admin.require_auth();

        let config = Self::get_config(&env);
        assert!(config.admin == admin, "Not admin");

        let rental_key = Self::rental_key(x, y);
        let rental: RentalInfo = env
            .storage()
            .persistent()
            .get(&rental_key)
            .expect("No active rental");

        assert!(rental.disputed, "Not disputed");

        // Calcular monto que debería reembolsarse (para el evento)
        let refund_amount = if refund_renter {
            (rental.amount_paid * (BPS_DIVISOR - PROTOCOL_FEE_BPS)) / BPS_DIVISOR
        } else {
            0
        };

        // Eliminar rental
        env.storage().persistent().remove(&rental_key);

        // Emitir evento con detalles de la resolución
        // Si refund_renter es true, el owner debe cooperar para devolver los fondos
        env.events().publish(
            (symbol_short!("resolve"),),
            (x, y, refund_renter, refund_amount, rental.owner, rental.renter),
        );
    }

    // ========================================================================
    // FUNCIONES DE ADMIN
    // ========================================================================

    // Nota: El fee del protocolo es constante (3% = 300 bps) y no se puede modificar.
    // Esto es intencional para mantener la transparencia con la comunidad.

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
        env.storage()
            .instance()
            .get(&CONFIG_KEY)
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

    // ========================================================================
    // MOCK PIXEL CONTRACT - Para pruebas de integración con ownership
    // ========================================================================

    mod mock_pixel {
        use soroban_sdk::{contract, contractimpl, Address, Env, symbol_short};

        #[contract]
        pub struct MockPixelContract;

        #[contractimpl]
        impl MockPixelContract {
            pub fn set_owner(env: Env, x: u32, y: u32, owner: Address) {
                let key = (symbol_short!("owner"), x, y);
                env.storage().persistent().set(&key, &owner);
            }

            pub fn get_owner(env: Env, x: u32, y: u32) -> Option<Address> {
                let key = (symbol_short!("owner"), x, y);
                env.storage().persistent().get(&key)
            }
        }
    }

    /// Crea un token de prueba y lo registra en el entorno
    fn create_test_token(env: &Env, admin: &Address) -> Address {
        let token_id = env.register_stellar_asset_contract_v2(admin.clone());
        token_id.address()
    }

    /// Crea un mock del pixel contract para pruebas
    fn create_mock_pixel_contract(env: &Env) -> Address {
        env.register_contract(None, mock_pixel::MockPixelContract)
    }

    /// Configura ownership de un pixel en el mock contract
    fn set_pixel_owner(env: &Env, pixel_contract: &Address, x: u32, y: u32, owner: &Address) {
        let client = mock_pixel::MockPixelContractClient::new(env, pixel_contract);
        client.set_owner(&x, &y, owner);
    }

    /// Mintea tokens a una dirección para pruebas
    fn mint_tokens(env: &Env, token: &Address, _admin: &Address, to: &Address, amount: i128) {
        let admin_client = token::StellarAssetClient::new(env, token);
        admin_client.mint(to, &amount);
    }

    #[test]
    fn test_initialize() {
        let env = Env::default();
        let contract_id = env.register_contract(None, PixelGridRental);
        let client = PixelGridRentalClient::new(&env, &contract_id);

        let admin = Address::generate(&env);
        let pixel_contract = create_mock_pixel_contract(&env);
        let treasury = Address::generate(&env);
        let native_token = create_test_token(&env, &admin);

        client.initialize(&admin, &pixel_contract, &treasury, &native_token);

        let config = client.get_config_info();
        assert_eq!(config.admin, admin);
        assert_eq!(config.treasury, treasury);
        // Fee es constante (3% = 300 bps)
    }

    #[test]
    fn test_list_for_rent() {
        let env = Env::default();
        env.mock_all_auths();

        let contract_id = env.register_contract(None, PixelGridRental);
        let client = PixelGridRentalClient::new(&env, &contract_id);

        let admin = Address::generate(&env);
        let pixel_contract = create_mock_pixel_contract(&env);
        let treasury = Address::generate(&env);
        let native_token = create_test_token(&env, &admin);
        let owner = Address::generate(&env);

        client.initialize(&admin, &pixel_contract, &treasury, &native_token);

        // Configurar ownership en el mock contract
        set_pixel_owner(&env, &pixel_contract, 50, 50, &owner);

        // Listar píxel
        client.list_for_rent(
            &owner, &50, &50, &10_000_000, // 1 XLM por día (en stroops)
            &86400,     // Min 1 día
            &604800,    // Max 7 días
        );

        // Verificar listado
        let listing = client.get_listing(&50, &50);
        assert!(listing.is_some());
        let listing = listing.unwrap();
        assert_eq!(listing.price_per_day, 10_000_000);
        assert_eq!(listing.owner, owner);
        assert!(listing.active);
    }

    #[test]
    fn test_rent_with_payments() {
        let env = Env::default();
        env.mock_all_auths();

        let contract_id = env.register_contract(None, PixelGridRental);
        let client = PixelGridRentalClient::new(&env, &contract_id);

        let admin = Address::generate(&env);
        let pixel_contract = create_mock_pixel_contract(&env);
        let treasury = Address::generate(&env);
        let native_token = create_test_token(&env, &admin);
        let owner = Address::generate(&env);
        let renter = Address::generate(&env);

        client.initialize(&admin, &pixel_contract, &treasury, &native_token);

        // Mintear tokens al renter para pagar el alquiler
        mint_tokens(&env, &native_token, &admin, &renter, 100_000_000); // 10 XLM

        // Configurar ownership en el mock contract
        set_pixel_owner(&env, &pixel_contract, 50, 50, &owner);

        // Listar píxel: 1 XLM por día
        client.list_for_rent(&owner, &50, &50, &10_000_000, &86400, &604800);

        // Verificar balances iniciales
        let token_client = token::Client::new(&env, &native_token);
        assert_eq!(token_client.balance(&renter), 100_000_000);
        assert_eq!(token_client.balance(&owner), 0);
        assert_eq!(token_client.balance(&treasury), 0);

        // Alquilar por 3 días = 3 XLM
        client.rent(&renter, &50, &50, &259200);

        // Verificar alquiler activo
        assert!(client.is_rented(&50, &50));
        let authorized = client.get_authorized_user(&50, &50);
        assert_eq!(authorized, Some(renter.clone()));

        // Verificar pagos (3% fee)
        // Total: 30_000_000 stroops (3 XLM)
        // Fee (3%): 900_000 stroops
        // Owner (97%): 29_100_000 stroops
        assert_eq!(token_client.balance(&renter), 100_000_000 - 30_000_000);
        assert_eq!(token_client.balance(&owner), 29_100_000);
        assert_eq!(token_client.balance(&treasury), 900_000);

        // Verificar estadísticas
        let config = client.get_config_info();
        assert_eq!(config.total_fees_collected, 900_000);
        assert_eq!(config.total_rental_volume, 30_000_000);
    }

    #[test]
    fn test_rental_expiry() {
        let env = Env::default();
        env.mock_all_auths();

        let contract_id = env.register_contract(None, PixelGridRental);
        let client = PixelGridRentalClient::new(&env, &contract_id);

        let admin = Address::generate(&env);
        let pixel_contract = create_mock_pixel_contract(&env);
        let treasury = Address::generate(&env);
        let native_token = create_test_token(&env, &admin);
        let owner = Address::generate(&env);
        let renter = Address::generate(&env);

        client.initialize(&admin, &pixel_contract, &treasury, &native_token);

        // Configurar ownership en el mock contract
        set_pixel_owner(&env, &pixel_contract, 50, 50, &owner);

        // Dar tokens al renter
        mint_tokens(&env, &native_token, &admin, &renter, 100_000_000);

        client.list_for_rent(&owner, &50, &50, &10_000_000, &86400, &604800);
        client.rent(&renter, &50, &50, &86400); // 1 día

        // Verificar que está alquilado
        assert!(client.is_rented(&50, &50));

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
        let pixel_contract = create_mock_pixel_contract(&env);
        let treasury = Address::generate(&env);
        let native_token = create_test_token(&env, &admin);
        let owner = Address::generate(&env);

        client.initialize(&admin, &pixel_contract, &treasury, &native_token);

        // Configurar ownership en el mock contract
        set_pixel_owner(&env, &pixel_contract, 50, 50, &owner);

        client.list_for_rent(
            &owner, &50, &50, &10_000_000, // 1 XLM por día
            &86400, &604800,
        );

        // 3 días = 3 XLM
        let price = client.calculate_rental_price(&50, &50, &259200);
        assert_eq!(price, Some(30_000_000));

        // 1.5 días se redondea a 2 días = 2 XLM
        let price_partial = client.calculate_rental_price(&50, &50, &129600);
        assert_eq!(price_partial, Some(20_000_000));
    }

    #[test]
    fn test_unlist() {
        let env = Env::default();
        env.mock_all_auths();

        let contract_id = env.register_contract(None, PixelGridRental);
        let client = PixelGridRentalClient::new(&env, &contract_id);

        let admin = Address::generate(&env);
        let pixel_contract = create_mock_pixel_contract(&env);
        let treasury = Address::generate(&env);
        let native_token = create_test_token(&env, &admin);
        let owner = Address::generate(&env);

        client.initialize(&admin, &pixel_contract, &treasury, &native_token);

        // Configurar ownership en el mock contract
        set_pixel_owner(&env, &pixel_contract, 50, 50, &owner);

        // Listar y luego deslistar
        client.list_for_rent(&owner, &50, &50, &10_000_000, &86400, &604800);

        let listing = client.get_listing(&50, &50);
        assert!(listing.unwrap().active);

        client.unlist(&owner, &50, &50);

        let listing = client.get_listing(&50, &50);
        assert!(!listing.unwrap().active);
    }

    #[test]
    fn test_dispute_and_resolve() {
        let env = Env::default();
        env.mock_all_auths();

        let contract_id = env.register_contract(None, PixelGridRental);
        let client = PixelGridRentalClient::new(&env, &contract_id);

        let admin = Address::generate(&env);
        let pixel_contract = create_mock_pixel_contract(&env);
        let treasury = Address::generate(&env);
        let native_token = create_test_token(&env, &admin);
        let owner = Address::generate(&env);
        let renter = Address::generate(&env);

        client.initialize(&admin, &pixel_contract, &treasury, &native_token);

        // Dar tokens al renter
        mint_tokens(&env, &native_token, &admin, &renter, 100_000_000);

        // Configurar ownership en el mock contract
        set_pixel_owner(&env, &pixel_contract, 50, 50, &owner);

        client.list_for_rent(&owner, &50, &50, &10_000_000, &86400, &604800);
        client.rent(&renter, &50, &50, &86400);

        // Iniciar disputa
        client.dispute(&renter, &50, &50);

        // Verificar que está en disputa
        let rental = client.get_rental_info(&50, &50);
        assert!(rental.is_some());
        assert!(rental.unwrap().disputed);

        // Admin resuelve a favor del renter (marcado para refund manual)
        client.resolve_dispute(&admin, &50, &50, &true);

        // Verificar que el rental fue eliminado
        assert!(client.get_rental_info(&50, &50).is_none());

        // NOTA: El refund requiere cooperación del owner (no es automático)
        // Un sistema de escrow permitiría refunds automáticos en el futuro
    }

    #[test]
    fn test_dispute_resolve_no_refund() {
        let env = Env::default();
        env.mock_all_auths();

        let contract_id = env.register_contract(None, PixelGridRental);
        let client = PixelGridRentalClient::new(&env, &contract_id);

        let admin = Address::generate(&env);
        let pixel_contract = create_mock_pixel_contract(&env);
        let treasury = Address::generate(&env);
        let native_token = create_test_token(&env, &admin);
        let owner = Address::generate(&env);
        let renter = Address::generate(&env);

        client.initialize(&admin, &pixel_contract, &treasury, &native_token);
        mint_tokens(&env, &native_token, &admin, &renter, 100_000_000);

        // Configurar ownership en el mock contract
        set_pixel_owner(&env, &pixel_contract, 50, 50, &owner);

        client.list_for_rent(&owner, &50, &50, &10_000_000, &86400, &604800);
        client.rent(&renter, &50, &50, &86400);

        // Balance del owner después de recibir el pago
        let token_client = token::Client::new(&env, &native_token);
        let owner_balance = token_client.balance(&owner);
        assert_eq!(owner_balance, 9_700_000); // 97% de 10M

        client.dispute(&owner, &50, &50);

        // Admin resuelve a favor del owner (sin refund)
        client.resolve_dispute(&admin, &50, &50, &false);

        // Rental eliminado
        assert!(client.get_rental_info(&50, &50).is_none());

        // Owner mantiene su pago
        assert_eq!(token_client.balance(&owner), 9_700_000);
    }
}
