// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.casosdificeis.dto.server.casos;

import org.eclipse.microprofile.openapi.annotations.media.Schema;

@Schema(
    name = "Transformacoes",
    description = "Uma saída para cada função do catálogo de transformações (D10, D42)."
)
public record TransformacoesDTO(
    Integer convertido,

    String numero,

    String data,

    String juntos,

    String versao,

    String comPadrao,

    String primeiro,

    TransformacoesSituacao situacao,

    Integer dobro
) {
}
