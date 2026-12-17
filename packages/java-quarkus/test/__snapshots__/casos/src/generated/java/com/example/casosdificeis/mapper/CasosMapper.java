// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.casosdificeis.mapper;

import com.example.casosdificeis.dto.server.casos.CasoDTO;
import com.example.casosdificeis.dto.server.casos.ResponseEnum;
import com.example.casosdificeis.dto.server.casos.TransformacoesDTO;
import com.example.casosdificeis.dto.server.casos.TransformacoesSituacao;
import com.example.casosdificeis.shared.ApiException;
import com.example.casosdificeis.shared.Nulls;
import com.example.casosdificeis.shared.Transforms;
import jakarta.enterprise.context.ApplicationScoped;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Objects;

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
                Nulls.get(body, v -> v.dia()),
                null,
                new TransformacoesDTO(
                    Transforms.convert(Nulls.get(body, v -> v.texto()), t -> Integer.valueOf(t.trim()), ApiException::invalidInput),
                    Transforms.formatNumber(Nulls.get(body, v -> v.xValor()), 2, RoundingMode.HALF_EVEN),
                    Transforms.formatDate(Nulls.get(body, v -> v.quando()), "dd/MM/yyyy HH:mm"),
                    Transforms.concat("-", Nulls.get(body, v -> v.class_()), Nulls.get(body, v -> v.codigo())),
                    "v1",
                    Objects.requireNonNullElse(Nulls.get(body, v -> v.livre()), "vazio"),
                    Transforms.firstNonNull(Nulls.get(body, v -> v.livre()), Nulls.get(body, v -> v.class_())),
                    CasosMapper.criarCasoTransform7(Nulls.get(body, v -> v.resposta())),
                    CasosMapper.criarCasoTransform8(Nulls.get(body, v -> v.default_()))));
    }

    /** Tabela de valores de transform-7 em criarCaso (D42). */
    public static TransformacoesSituacao criarCasoTransform7(ResponseEnum value) {
        if (value == null) {
            return null;
        }
        return switch (value) {
            case SIM -> TransformacoesSituacao.SIM;
            case NAO -> TransformacoesSituacao.NAO;
            case VALUE_1_DIA -> TransformacoesSituacao.UM_DIA;
        };
    }

    /** Código livre de transform-8 em criarCaso (D10). Erros aparecem ao compilar o projeto. */
    public static Integer criarCasoTransform8(Integer valor) {
        return valor == null ? null : valor * 2;
    }
}
