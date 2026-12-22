package com.superfast.delivery.controller;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.superfast.delivery.dto.AiDtos;
import com.superfast.delivery.security.UserPrincipal;
import com.superfast.delivery.service.AiVaultService;
import com.superfast.delivery.service.LogisticsAiToolService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Standard Model Context Protocol (MCP) JSON-RPC 2.0 HTTP endpoint (/api/mcp)
 * exposing Super Fast Delivery tools to external AI clients (Claude Desktop, Cursor, Antigravity).
 */
@RestController
@RequestMapping("/api/mcp")
public class McpController {

    private final LogisticsAiToolService toolService;
    private final AiVaultService aiVaultService;
    private final ObjectMapper objectMapper;

    public McpController(
            LogisticsAiToolService toolService,
            AiVaultService aiVaultService,
            ObjectMapper objectMapper) {
        this.toolService = toolService;
        this.aiVaultService = aiVaultService;
        this.objectMapper = objectMapper;
    }

    @PostMapping
    @SuppressWarnings("unchecked")
    public ResponseEntity<Map<String, Object>> handleRpc(
            @AuthenticationPrincipal UserPrincipal principal,
            @RequestBody Map<String, Object> rpcRequest) {
        Object id = rpcRequest.get("id");
        String method = String.valueOf(rpcRequest.getOrDefault("method", ""));

        AiDtos.AiConfigStatusDto cfg = aiVaultService.getPublicOrAdminStatus();
        if (!cfg.mcpEnabled()) {
            return ResponseEntity.status(403).body(jsonRpcError(id, -32003, "MCP Server hiện đang bị Admin tổng tạm tắt."));
        }

        if ("initialize".equals(method)) {
            return ResponseEntity.ok(jsonRpcResult(id, Map.of(
                    "protocolVersion", "2024-11-05",
                    "serverInfo", Map.of(
                            "name", "super-fast-delivery-mcp",
                            "version", "1.0.0"
                    ),
                    "capabilities", Map.of("tools", Map.of())
            )));
        }

        if ("tools/list".equals(method)) {
            return ResponseEntity.ok(jsonRpcResult(id, Map.of(
                    "tools", toolService.getMcpToolDefinitions()
            )));
        }

        if ("tools/call".equals(method)) {
            Map<String, Object> params = rpcRequest.get("params") instanceof Map<?, ?> m
                    ? (Map<String, Object>) m
                    : Map.of();
            String name = String.valueOf(params.getOrDefault("name", ""));
            Map<String, Object> args = params.get("arguments") instanceof Map<?, ?> a
                    ? (Map<String, Object>) a
                    : Map.of();
            Map<String, Object> toolOutput = toolService.executeTool(name, args, principal);
            String serialized;
            try {
                serialized = objectMapper.writeValueAsString(toolOutput);
            } catch (Exception ex) {
                serialized = String.valueOf(toolOutput);
            }
            return ResponseEntity.ok(jsonRpcResult(id, Map.of(
                    "content", List.of(Map.of(
                            "type", "text",
                            "text", serialized
                    )),
                    "isError", toolOutput.containsKey("error")
            )));
        }

        return ResponseEntity.badRequest().body(jsonRpcError(id, -32601, "Unsupported MCP method: " + method));
    }

    private static Map<String, Object> jsonRpcResult(Object id, Object result) {
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("jsonrpc", "2.0");
        map.put("id", id);
        map.put("result", result);
        return map;
    }

    private static Map<String, Object> jsonRpcError(Object id, int code, String message) {
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("jsonrpc", "2.0");
        map.put("id", id);
        map.put("error", Map.of("code", code, "message", message));
        return map;
    }
}
