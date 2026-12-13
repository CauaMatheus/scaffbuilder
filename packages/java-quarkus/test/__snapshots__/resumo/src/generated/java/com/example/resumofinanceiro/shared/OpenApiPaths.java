// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.resumofinanceiro.shared;

import java.util.LinkedHashMap;
import java.util.Map;
import org.eclipse.microprofile.config.Config;
import org.eclipse.microprofile.config.ConfigProvider;
import org.eclipse.microprofile.openapi.OASFactory;
import org.eclipse.microprofile.openapi.OASFilter;
import org.eclipse.microprofile.openapi.models.OpenAPI;
import org.eclipse.microprofile.openapi.models.PathItem;
import org.eclipse.microprofile.openapi.models.Paths;

/**
 * Tira dos paths da documentação o caminho base do serviço (quarkus.http.root-path e
 * quarkus.rest.path), que o Quarkus acrescenta. Na spec, esse caminho faz parte da URL do
 * servidor; sem o filtro, ele apareceria duas vezes (D47).
 */
public class OpenApiPaths implements OASFilter {

    @Override
    public void filterOpenAPI(OpenAPI openAPI) {
        Config config = ConfigProvider.getConfig();
        String root = config.getOptionalValue("quarkus.http.root-path", String.class).orElse("/");
        String rest = config.getOptionalValue("quarkus.rest.path", String.class).orElse("/");
        String base = (root + "/" + rest).replaceAll("/+", "/").replaceAll("/$", "");
        Paths paths = openAPI.getPaths();
        if (base.isEmpty() || paths == null || paths.getPathItems() == null) {
            return;
        }
        Paths stripped = OASFactory.createPaths();
        for (Map.Entry<String, PathItem> entry : new LinkedHashMap<>(paths.getPathItems()).entrySet()) {
            String path = entry.getKey();
            stripped.addPathItem(path.startsWith(base + "/") ? path.substring(base.length()) : path, entry.getValue());
        }
        openAPI.setPaths(stripped);
    }
}
