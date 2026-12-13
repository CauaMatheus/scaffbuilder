// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.casosdificeis.mapper;

import com.example.casosdificeis.dto.server.casos.CasoDTO;
import com.example.casosdificeis.shared.Nulls;
import jakarta.enterprise.context.ApplicationScoped;

/**
 * Mapeamento entre os campos dos endpoints do grupo casos, como desenhado no canvas.
 */
@ApplicationScoped
public class CasosMapper {

    /** Corpo da resposta de criarCaso. */
    public CasoDTO criarCaso(CasoDTO body) {
        return new CasoDTO(
                Nulls.get(body, v -> v.class_()),
                Nulls.get(body, v -> v.default_()),
                null,
                null,
                null,
                Nulls.get(body, v -> v.etiquetas()),
                Nulls.get(body, v -> v.resposta()),
                Nulls.get(body, v -> v.filho()),
                Nulls.get(body, v -> v.pets()),
                Nulls.get(body, v -> v.quando()),
                Nulls.get(body, v -> v.dia()));
    }
}
