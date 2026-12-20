using SchedulingService.Api.Endpoints;
using SchedulingService.Api.Middleware;
using SchedulingService.Application.Services;
using SchedulingService.Infrastructure;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddInfrastructure(builder.Configuration);
builder.Services.AddScoped<AvailabilityService>();
builder.Services.AddExceptionHandler<ProblemDetailsExceptionHandler>();
builder.Services.AddProblemDetails();

var app = builder.Build();

app.UseExceptionHandler();
app.MapGet("/health", () => Results.Ok());
app.MapAvailabilityEndpoints();

app.Run();

/// <summary>Entry point marker so tests can host the API in memory.</summary>
public partial class Program;
