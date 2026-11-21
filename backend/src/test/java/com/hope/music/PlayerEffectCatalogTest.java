package com.hope.music;

import com.hope.music.effects.controller.PlayerEffectCatalogController;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;

import static org.assertj.core.api.Assertions.assertThat;

class PlayerEffectCatalogTest {
    @Test void repeatedInstallAndVersionWithdrawal() {
        var db = new DriverManagerDataSource("jdbc:h2:mem:effect_catalog;MODE=MySQL;DB_CLOSE_DELAY=-1","sa","");
        var migration = new ResourceDatabasePopulator(new ClassPathResource("db/008_player_effects.sql"));
        migration.execute(db);
        var jdbc = JdbcClient.create(db);
        var api = new PlayerEffectCatalogController(jdbc);
        assertThat(api.catalog().getBody().data().complete()).isTrue();
        assertThat(api.catalog().getBody().data().releases()).isEmpty();
        for (String version : new String[]{"1.0.0","1.1.0"}) {
            jdbc.sql("""
                INSERT INTO player_effect_release VALUES
                ('glass',?,'effect','玻璃','折射',1,1,'manifest.json',NULL,'cover',TRUE)
                """).param(version).update();
        }
        migration.execute(db);
        assertThat(api.catalog().getBody().data().releases()).hasSize(2);
        jdbc.sql("UPDATE player_effect_release SET published=FALSE WHERE work_version='1.1.0'").update();
        assertThat(api.catalog().getBody().data().releases()).singleElement()
                .satisfies(r -> assertThat(r.version()).isEqualTo("1.0.0"));
    }
}
