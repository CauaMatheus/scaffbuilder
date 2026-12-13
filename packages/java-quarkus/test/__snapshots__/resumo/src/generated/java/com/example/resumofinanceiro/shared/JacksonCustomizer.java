// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.resumofinanceiro.shared;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.module.SimpleModule;
import io.quarkus.jackson.ObjectMapperCustomizer;
import jakarta.inject.Singleton;
import java.time.LocalDateTime;

/**
 * Registra o formato de datas do {@link UtcDateTime} no ObjectMapper usado pelos resources e
 * pelos clients.
 */
@Singleton
public class JacksonCustomizer implements ObjectMapperCustomizer {

    /** Aplicado por último, depois do módulo de datas que o Quarkus registra, para prevalecer sobre ele. */
    @Override
    public int priority() {
        return MINIMUM_PRIORITY;
    }

    @Override
    public void customize(ObjectMapper mapper) {
        SimpleModule module = new SimpleModule("scaffbuilder-utc-date-time");
        module.addSerializer(LocalDateTime.class, new UtcDateTime.Serializer());
        module.addDeserializer(LocalDateTime.class, new UtcDateTime.Deserializer());
        mapper.registerModule(module);
    }
}
