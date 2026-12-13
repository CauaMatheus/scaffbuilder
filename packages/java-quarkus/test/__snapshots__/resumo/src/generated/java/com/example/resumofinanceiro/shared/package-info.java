// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
@OpenAPIDefinition(
    info = @Info(
        title = "Resumo Financeiro - API fictícia",
        version = "1.0.0",
        description = "API principal fictícia de \"resumo financeiro do cliente\", escrita para os cenários de referência do scaffbuilder (docs/decisions.md, D40). Não representa nenhum sistema real."
    ),
    servers = @Server(url = "https://resumo.banco.test/api/v1"),
    tags = @Tag(name = "Resumo"),
    components = @Components(
        responses = @APIResponse(
            name = "Erro",
            description = "Erro",
            content = @Content(
                mediaType = "application/json",
                schema = @Schema(implementation = RespostaErroDTO.class)
            )
        )
    )
)
package com.example.resumofinanceiro.shared;

import com.example.resumofinanceiro.dto.server.error.RespostaErroDTO;
import org.eclipse.microprofile.openapi.annotations.Components;
import org.eclipse.microprofile.openapi.annotations.OpenAPIDefinition;
import org.eclipse.microprofile.openapi.annotations.info.Info;
import org.eclipse.microprofile.openapi.annotations.media.Content;
import org.eclipse.microprofile.openapi.annotations.media.Schema;
import org.eclipse.microprofile.openapi.annotations.responses.APIResponse;
import org.eclipse.microprofile.openapi.annotations.servers.Server;
import org.eclipse.microprofile.openapi.annotations.tags.Tag;
