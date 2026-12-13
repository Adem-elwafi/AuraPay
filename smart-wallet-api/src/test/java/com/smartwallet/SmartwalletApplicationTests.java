package com.smartwallet;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.boot.test.context.SpringBootTest;

// Nécessite un MySQL local : définir RUN_INTEGRATION_TESTS=true pour l'exécuter
@EnabledIfEnvironmentVariable(named = "RUN_INTEGRATION_TESTS", matches = "true")
@SpringBootTest
class SmartwalletApplicationTests {

	@Test
	void contextLoads() {
	}

}
