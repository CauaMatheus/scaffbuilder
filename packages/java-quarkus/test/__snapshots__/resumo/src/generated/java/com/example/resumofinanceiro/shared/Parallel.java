// Gerado pelo scaffbuilder. Não edite: este arquivo é recriado a cada geração (src/generated, D4).
package com.example.resumofinanceiro.shared;

import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Future;
import java.util.concurrent.Semaphore;
import java.util.function.Function;
import org.eclipse.microprofile.context.ThreadContext;

/**
 * Chamadas em paralelo (D16): mantém a ordem, respeita o limite de concorrência e cancela o
 * resto na primeira falha.
 */
@ApplicationScoped
public class Parallel {

    @Inject
    ThreadContext threadContext;

    public Tasks tasks() {
        return new Tasks(threadContext);
    }

    /**
     * Aplica {@code fn} a cada item, com no máximo {@code limit} itens ao mesmo tempo. Só
     * {@code limit} tarefas existem por vez, para a memória não crescer com o tamanho da lista.
     */
    public <T, R> List<R> map(List<T> items, int limit, Function<T, R> fn) {
        if (items == null || items.isEmpty()) {
            return List.of();
        }
        Semaphore permits = new Semaphore(Math.max(1, limit));
        List<Future<R>> futures = new ArrayList<>(items.size());
        try (Tasks tasks = tasks()) {
            for (T item : items) {
                permits.acquireUninterruptibly();
                if (tasks.failed()) {
                    permits.release();
                    break;
                }
                futures.add(tasks.fork(() -> {
                    try {
                        return fn.apply(item);
                    } finally {
                        permits.release();
                    }
                }));
            }
            tasks.join();
        }
        List<R> results = new ArrayList<>(futures.size());
        for (Future<R> future : futures) {
            results.add(future.resultNow());
        }
        return results;
    }
}
